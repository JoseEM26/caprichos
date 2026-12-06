import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../comun/prisma/prisma.service';
import { diaCalendarioLima } from '../../comun/fechas-lima';
import { MensajesService } from '../mensajes/mensajes.service';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { UsuarioAutenticado } from '../acceso/acceso.tipos';
import { chatsDeClientes } from './cumpleanos-chat';
import { proximosCumpleanos } from './escritorio-operativo.service';

export interface TextosSaludo {
  saludo: string;
  saludoCortesia: string;
  anticipado: string;
  anticipadoCortesia: string;
}

export const CLAVE_SALUDO = 'cumple_saludo_texto';
export const CLAVE_SALUDO_CORTESIA = 'cumple_saludo_cortesia_texto';
export const CLAVE_ANTICIPADO = 'cumple_anticipado_texto';
export const CLAVE_ANTICIPADO_CORTESIA = 'cumple_anticipado_cortesia_texto';
/** Con cuántos días de anticipación se puede saludar. */
export const DIAS_ANTICIPO = 7;
export const LARGO_MAX_SALUDO = 600;
export const SALUDO_POR_DEFECTO =
  '¡Hola {nombre}! Feliz cumpleaños de parte de todo el equipo de Caprichos. Que tengas un día muy bonito, lleno de cosas dulces. ¡Un abrazo!';
export const SALUDO_CORTESIA_POR_DEFECTO =
  '¡Hola {nombre}! Feliz cumpleaños de parte de todo el equipo de Caprichos. Hoy, por tu día, te regalamos un capricho de cumpleaños ✨: un frappe de 16 oz + 1 dona o galleta de cualquier sabor, válido solo hoy, presentando tu documento. ¡Te esperamos!';

export const ANTICIPADO_POR_DEFECTO =
  '¡Hola {nombre}! Se acerca tu cumpleaños ({cuando}) y desde ya todo el equipo de Caprichos te manda un abrazo y los mejores deseos. ¡Que lo disfrutes mucho!';
export const ANTICIPADO_CORTESIA_POR_DEFECTO =
  '¡Hola {nombre}! Se acerca tu cumpleaños ({cuando}) y desde ya todo el equipo de Caprichos te manda un abrazo. El día de tu cumpleaños te esperamos con un capricho ✨: un frappe de 16 oz + 1 dona o galleta de cualquier sabor, válido solo ese día, presentando tu documento.';

/** Texto guardado en la tabla parametro, o el de por defecto si está vacío o no es texto. */
export function textoSaludo(valor: unknown, defecto: string): string {
  return typeof valor === 'string' && valor.trim() ? valor : defecto;
}

/** Cambia {nombre} por el nombre de pila. */
export function armarSaludo(plantilla: string, nombre: string, cuando = ''): string {
  return plantilla.split('{nombre}').join(nombre).split('{cuando}').join(cuando);
}

export function urlWaMe(telefono: string, texto: string): string {
  return `https://wa.me/51${telefono}?text=${encodeURIComponent(texto)}`;
}

/** Valida una plantilla del admin: texto no vacío, máximo 600 caracteres y con {nombre}. */
export function validarPlantillaSaludo(valor: unknown): string {
  const texto = typeof valor === 'string' ? valor.trim() : '';
  if (!texto) throw new BadRequestException({ codigo: 'TEXTO_VACIO', mensaje: 'Escribe el mensaje del saludo' });
  if (texto.length > LARGO_MAX_SALUDO) {
    throw new BadRequestException({ codigo: 'TEXTO_MUY_LARGO', mensaje: `El mensaje no puede pasar de ${LARGO_MAX_SALUDO} caracteres` });
  }
  if (!texto.includes('{nombre}')) {
    throw new BadRequestException({ codigo: 'FALTA_NOMBRE', mensaje: 'El mensaje debe incluir {nombre} para poner el nombre del cliente' });
  }
  return texto;
}

@Injectable()
export class CumpleanosSaludoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mensajes: MensajesService,
    private readonly auditoria: AuditoriaService,
  ) {}

  /** Los cuatro textos vigentes (guardados o por defecto). */
  async leerTextos(): Promise<TextosSaludo> {
    const claves = [CLAVE_SALUDO, CLAVE_SALUDO_CORTESIA, CLAVE_ANTICIPADO, CLAVE_ANTICIPADO_CORTESIA];
    const [a, b, c, d] = await Promise.all(claves.map((clave) => this.prisma.parametro.findUnique({ where: { clave } })));
    return {
      saludo: textoSaludo(a?.valor, SALUDO_POR_DEFECTO),
      saludoCortesia: textoSaludo(b?.valor, SALUDO_CORTESIA_POR_DEFECTO),
      anticipado: textoSaludo(c?.valor, ANTICIPADO_POR_DEFECTO),
      anticipadoCortesia: textoSaludo(d?.valor, ANTICIPADO_CORTESIA_POR_DEFECTO),
    };
  }

  async guardarTextos(cuerpo: unknown): Promise<TextosSaludo> {
    const body = (cuerpo ?? {}) as Record<string, unknown>;
    const actual = await this.leerTextos();
    // Los de anticipación son opcionales: si no llegan, se conservan los vigentes.
    const nuevo: TextosSaludo = {
      saludo: validarPlantillaSaludo(body.saludo),
      saludoCortesia: validarPlantillaSaludo(body.saludoCortesia),
      anticipado: body.anticipado === undefined ? actual.anticipado : validarPlantillaSaludo(body.anticipado),
      anticipadoCortesia: body.anticipadoCortesia === undefined ? actual.anticipadoCortesia : validarPlantillaSaludo(body.anticipadoCortesia),
    };
    const pares: [string, string][] = [
      [CLAVE_SALUDO, nuevo.saludo],
      [CLAVE_SALUDO_CORTESIA, nuevo.saludoCortesia],
      [CLAVE_ANTICIPADO, nuevo.anticipado],
      [CLAVE_ANTICIPADO_CORTESIA, nuevo.anticipadoCortesia],
    ];
    await this.prisma.$transaction(
      pares.map(([clave, valor]) => this.prisma.parametro.upsert({ where: { clave }, create: { clave, valor }, update: { valor } })),
    );
    return nuevo;
  }

  /**
   * Saluda a un cliente que cumple hoy o en los próximos 7 días (con el texto de anticipación si aún no es el día). Si hay chat con ventana de 24 h abierta, envía por WhatsApp (SISTEMA).
   * Si no, devuelve un enlace wa.me para que el personal lo abra (WA_ME). Sin chat ni celular: 409 SIN_CONTACTO.
   */
  async saludar(partyIdRaw: string, conCortesia: boolean, usuario: UsuarioAutenticado, ip?: string, ahora: Date = new Date()) {
    if (!/^\d+$/.test(String(partyIdRaw ?? ''))) throw new BadRequestException({ codigo: 'ID_INVALIDO', mensaje: 'Cliente no válido' });
    const partyId = BigInt(partyIdRaw);
    const rol = await this.prisma.partyRole.findFirst({
      where: { party_id: partyId, rol: 'CLIENTE', hasta: null },
      select: {
        party: { select: { persona: { select: { nombres: true, cumple_dia: true, cumple_mes: true } }, cuentaCliente: { select: { telefono: true } } } },
      },
    });
    if (!rol?.party) throw new NotFoundException({ codigo: 'CLIENTE_NO_ENCONTRADO', mensaje: 'No encontramos a ese cliente' });
    const persona = rol.party.persona;
    const cumple = persona
      ? proximosCumpleanos([{ nombre: '', rol: '', dia: persona.cumple_dia ?? 0, mes: persona.cumple_mes ?? 0 }], diaCalendarioLima(ahora), DIAS_ANTICIPO, 1)[0]
      : undefined;
    if (!persona || !persona.cumple_dia || !persona.cumple_mes || !cumple) {
      throw new BadRequestException({
        codigo: 'NO_ES_CUMPLEANOS_HOY',
        mensaje: `Solo se puede saludar desde ${DIAS_ANTICIPO} días antes de su cumpleaños`,
      });
    }

    const telefono = rol.party.cuentaCliente?.telefono ?? null;
    const chat = (await chatsDeClientes(this.prisma, [{ partyId, telefono }], ahora)).get(String(partyId));
    const textos = await this.leerTextos();
    const nombre = persona.nombres.trim().split(/\s+/)[0] ?? '';
    const hoyEs = cumple.enDias === 0;
    const plantilla = hoyEs ? (conCortesia ? textos.saludoCortesia : textos.saludo) : conCortesia ? textos.anticipadoCortesia : textos.anticipado;
    const texto = armarSaludo(plantilla, nombre, cumple.enDias === 1 ? 'mañana' : `el ${cumple.fecha}`);

    if (chat?.ventanaAbierta && chat.conversacionId) {
      await this.mensajes.enviar(chat.conversacionId, texto, usuario, ip);
      await this.auditar(usuario, partyId, 'SISTEMA', conCortesia, ip);
      return { canal: 'SISTEMA' as const, enviado: true as const };
    }
    if (telefono) {
      await this.auditar(usuario, partyId, 'WA_ME', conCortesia, ip);
      return { canal: 'WA_ME' as const, url: urlWaMe(telefono, texto) };
    }
    throw new ConflictException({
      codigo: 'SIN_CONTACTO',
      mensaje: 'No hay un chat abierto con este cliente ni un celular registrado. No se puede saludar por ahora.',
    });
  }

  private async auditar(usuario: UsuarioAutenticado, partyId: bigint, canal: string, conCortesia: boolean, ip?: string) {
    await this.auditoria.registrar({
      categoria: 'CAMBIO',
      modulo: 'escritorio',
      accion: 'SALUDO_CUMPLEANOS',
      entidad: 'party',
      entidadId: partyId,
      partyId: usuario.partyId,
      despues: { canal, conCortesia },
      ip,
    });
  }
}
