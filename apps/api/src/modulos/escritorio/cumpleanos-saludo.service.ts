import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../comun/prisma/prisma.service';
import { diaCalendarioLima, esCumpleanosHoy } from '../../comun/fechas-lima';
import { MensajesService } from '../mensajes/mensajes.service';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { UsuarioAutenticado } from '../acceso/acceso.tipos';
import { chatsDeClientes } from './cumpleanos-chat';

export const CLAVE_SALUDO = 'cumple_saludo_texto';
export const CLAVE_SALUDO_CORTESIA = 'cumple_saludo_cortesia_texto';
export const LARGO_MAX_SALUDO = 600;
export const SALUDO_POR_DEFECTO =
  '¡Hola {nombre}! Feliz cumpleaños de parte de todo el equipo de Caprichos. Que tengas un día muy bonito, lleno de cosas dulces. ¡Un abrazo!';
export const SALUDO_CORTESIA_POR_DEFECTO =
  '¡Hola {nombre}! Feliz cumpleaños de parte de todo el equipo de Caprichos. Hoy, por tu día, puedes recoger en Caprichos una cortesía: cualquier bebida de la carta, válida solo hoy, presentando tu documento. ¡Te esperamos!';

/** Texto guardado en la tabla parametro, o el de por defecto si está vacío o no es texto. */
export function textoSaludo(valor: unknown, defecto: string): string {
  return typeof valor === 'string' && valor.trim() ? valor : defecto;
}

/** Cambia {nombre} por el nombre de pila. */
export function armarSaludo(plantilla: string, nombre: string): string {
  return plantilla.split('{nombre}').join(nombre);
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

  /** Los dos textos vigentes (guardados o por defecto). */
  async leerTextos(): Promise<{ saludo: string; saludoCortesia: string }> {
    const [saludo, cortesia] = await Promise.all([
      this.prisma.parametro.findUnique({ where: { clave: CLAVE_SALUDO } }),
      this.prisma.parametro.findUnique({ where: { clave: CLAVE_SALUDO_CORTESIA } }),
    ]);
    return {
      saludo: textoSaludo(saludo?.valor, SALUDO_POR_DEFECTO),
      saludoCortesia: textoSaludo(cortesia?.valor, SALUDO_CORTESIA_POR_DEFECTO),
    };
  }

  async guardarTextos(cuerpo: unknown): Promise<{ saludo: string; saludoCortesia: string }> {
    const body = (cuerpo ?? {}) as Record<string, unknown>;
    const saludo = validarPlantillaSaludo(body.saludo);
    const saludoCortesia = validarPlantillaSaludo(body.saludoCortesia);
    await this.prisma.$transaction([
      this.prisma.parametro.upsert({ where: { clave: CLAVE_SALUDO }, create: { clave: CLAVE_SALUDO, valor: saludo }, update: { valor: saludo } }),
      this.prisma.parametro.upsert({
        where: { clave: CLAVE_SALUDO_CORTESIA },
        create: { clave: CLAVE_SALUDO_CORTESIA, valor: saludoCortesia },
        update: { valor: saludoCortesia },
      }),
    ]);
    return { saludo, saludoCortesia };
  }

  /**
   * Saluda a un cliente que cumple HOY. Si hay chat con ventana de 24 h abierta, envía por WhatsApp (SISTEMA).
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
    if (!persona || !esCumpleanosHoy(persona.cumple_dia, persona.cumple_mes, diaCalendarioLima(ahora))) {
      throw new BadRequestException({ codigo: 'NO_ES_CUMPLEANOS_HOY', mensaje: 'Solo se puede saludar el día de su cumpleaños' });
    }

    const telefono = rol.party.cuentaCliente?.telefono ?? null;
    const chat = (await chatsDeClientes(this.prisma, [{ partyId, telefono }], ahora)).get(String(partyId));
    const textos = await this.leerTextos();
    const nombre = persona.nombres.trim().split(/\s+/)[0] ?? '';
    const texto = armarSaludo(conCortesia ? textos.saludoCortesia : textos.saludo, nombre);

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
