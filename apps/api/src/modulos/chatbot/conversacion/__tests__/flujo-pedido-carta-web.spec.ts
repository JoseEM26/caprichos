import { transicionarEstado } from '../maquina-estados';
import { normalizarEntrada } from '../normalizador-entrada.util';
import { armarBienvenida, conPresentacionVirtual } from '../bienvenida.util';
import { ContextoConversacion, FlujoConversacion } from '../tipos-conversacion';

const URL = 'https://caprichos.pe/';
const abierto = { abierta: true } as any;
const ctx = (extra: Partial<ContextoConversacion> = {}): ContextoConversacion => ({
  datosLocal: abierto,
  categoriasCarta: [{ id: 'c1', nombre: 'Postres', productos: [{ id: 'p1', nombre: 'Cheesecake', precio: 10, disponible: true, tamanos: [], grupos: [] }] }],
  cartaUrlPublica: URL,
  empujarCartaWeb: true,
  ...extra,
});
const flujoInicial = (): FlujoConversacion => ({ version: 1, estado: 'MENU', repreguntasFallidas: 0 });
const paso = (flujo: FlujoConversacion, texto: string, id?: string, c = ctx()) =>
  transicionarEstado(flujo, id ? { tipo: 'boton', texto: '', textoOriginal: texto, id } : normalizarEntrada({ tipo: 'texto', texto } as any), c);
const textoDe = (r: any) => String(r.acciones[0]?.texto ?? '');
const botonesDe = (r: any): string[] => (r.acciones[0]?.botones ?? []).map((b: any) => b.id);

describe('Pedir por el chat: primero se invita a la carta virtual (hasta 2 veces)', () => {
  it('1.ª vez: texto con el link, el % de puntos y la pregunta de si lo esperamos; con botones claros', () => {
    const r = paso(flujoInicial(), 'quiero pedir', 'pedir');
    expect(textoDe(r)).toContain(URL);
    expect(textoDe(r)).toContain('5% de tu compra en puntos');
    expect(textoDe(r)).toContain('te espere en línea');
    expect(botonesDe(r)).toEqual(['ped_web_espero', 'ped_aqui', 'btn_persona']);
    expect(r.nuevoFlujo.empujeWeb).toBe(1);
  });

  it('2.ª vez (insiste por aquí): recordatorio corto con el link y la opción del asesor', () => {
    const r1 = paso(flujoInicial(), 'quiero pedir', 'pedir');
    const r2 = paso(r1.nuevoFlujo, 'Prefiero por aquí', 'ped_aqui');
    expect(textoDe(r2)).toContain(URL);
    expect(botonesDe(r2)).toEqual(['ped_aqui', 'ped_web_espero', 'btn_persona']);
    expect(r2.nuevoFlujo.empujeWeb).toBe(2);
  });

  it('3.ª vez: ya no insiste y sigue el pedido por el chat (pregunta cómo lo quiere)', () => {
    const r1 = paso(flujoInicial(), 'quiero pedir', 'pedir');
    const r2 = paso(r1.nuevoFlujo, 'Prefiero por aquí', 'ped_aqui');
    const r3 = paso(r2.nuevoFlujo, 'Sí, por aquí', 'ped_aqui');
    expect(r3.nuevoEstado).toBe('PEDIDO_MODALIDAD');
  });

  it('«Sí, te espero»: el bot espera, no toma el pedido', () => {
    const r1 = paso(flujoInicial(), 'quiero pedir', 'pedir');
    const r = paso(r1.nuevoFlujo, 'Sí, te espero', 'ped_web_espero');
    expect(r.nuevoEstado).toBe('MENU');
    expect(textoDe(r)).toContain('Te espero');
  });

  it('apagado desde la configuración (empujarCartaWeb falso) no se invita', () => {
    const r = paso(flujoInicial(), 'quiero pedir', 'pedir', ctx({ empujarCartaWeb: false }));
    expect(r.nuevoEstado).toBe('PEDIDO_MODALIDAD');
  });

  it('sin link de la carta no se invita: el pedido sigue como siempre', () => {
    const r = paso(flujoInicial(), 'quiero pedir', 'pedir', ctx({ cartaUrlPublica: undefined }));
    expect(r.nuevoEstado).toBe('PEDIDO_MODALIDAD');
  });

  it('con una persona atendiendo (modo asistido) no se invita', () => {
    const f = { ...flujoInicial(), estado: 'ATENCION_PERSONA' } as FlujoConversacion;
    const r = paso(f, 'quiero pedir', 'pedir', ctx({ modoAsistido: true }));
    expect(textoDe(r)).not.toContain('NUEVA CARTA VIRTUAL');
  });

  it('pasadas 6 horas la invitación vuelve a empezar', () => {
    const viejo = { ...flujoInicial(), empujeWeb: 2, empujeWebTs: Date.now() - 7 * 3600_000 };
    const r = paso(viejo, 'quiero pedir', 'pedir');
    expect(textoDe(r)).toContain('NUEVA CARTA VIRTUAL');
    expect(r.nuevoFlujo.empujeWeb).toBe(1);
  });
});

describe('Saludo: dice que es una asistente virtual', () => {
  it('el saludo por defecto lo dice', () => {
    expect(armarBienvenida('Ana', abierto, { linkCarta: URL })).toContain('asistente virtual');
  });
  it('un texto antiguo guardado en la configuración también se corrige', () => {
    expect(conPresentacionVirtual('¡Hola! Soy Capri, la asistente de Caprichos.')).toBe('¡Hola! Soy Capri, la asistente virtual de Caprichos.');
    expect(conPresentacionVirtual('Soy Capri, la asistente virtual de X')).toBe('Soy Capri, la asistente virtual de X');
  });
});
