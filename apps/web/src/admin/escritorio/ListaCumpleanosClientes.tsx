import { useEffect, useState } from 'react';
import { api, ErrorApi } from '../../comun/api';
import { useSesion } from '../../comun/sesion';
import { tieneRolUsuario } from '../../comun/rolesUsuario';

/** Un cliente que cumple años en la ventana. Nunca trae edad ni fecha completa; el celular va enmascarado. */
export interface ClienteCumple {
  nombre: string;
  fecha: string;
  enDias: number;
  etiqueta: string;
  partyId: string;
  conversacionId: string | null;
  celular: string | null;
  ventanaAbierta: boolean;
  /** Celular completo: solo si hay ventana abierta y quien mira tiene mensajes/ver. */
  chatCelular: string | null;
  /** Cumple hoy o en los próximos 7 días y hay chat abierto o celular registrado. */
  puedeSaludar: boolean;
  /** Ya recibió una cortesía de cumpleaños este año (solo se calcula para quien cumple hoy). */
  cortesiaEsteAnio: boolean;
}

interface RespuestaClientes {
  ventanaDias: number;
  proximos: ClienteCumple[];
}

interface TextosSaludo {
  saludo: string;
  saludoCortesia: string;
  anticipado: string;
  anticipadoCortesia: string;
}

type Periodo = 'hoy' | '7' | '30';
const PERIODOS: { id: Periodo; texto: string; dias: number; vacio: string }[] = [
  { id: 'hoy', texto: 'Hoy', dias: 0, vacio: 'Hoy no cumple años nadie' },
  { id: '7', texto: '7 días', dias: 7, vacio: 'Sin cumpleaños en los próximos 7 días' },
  { id: '30', texto: 'Este mes', dias: 30, vacio: 'Sin cumpleaños en los próximos 30 días' },
];

const RUTA = '/admin/escritorio/cumpleanos-clientes';
const RUTA_MENSAJE = `${RUTA}/mensaje`;
const MAX_TEXTO = 600;

const botonPrincipal = {
  minHeight: 44, padding: '0 14px', borderRadius: 12, border: 'none', cursor: 'pointer', fontFamily: 'inherit',
  fontWeight: 800, fontSize: 14, background: '#2F7A45', color: '#FFFFFF',
} as const;

/** Botón «Enviar saludo» y casilla «Incluir cortesía» para quien cumple hoy. */
function SaludoCliente({ cliente, onListo }: { cliente: ClienteCumple; onListo: () => void }) {
  const [conCortesia, setConCortesia] = useState(true);
  const [cargando, setCargando] = useState(false);
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);

  const enviar = async () => {
    setCargando(true);
    setMensaje(null);
    try {
      const r = await api.post<{ canal: 'SISTEMA' | 'WA_ME'; enviado?: true; url?: string }>(
        `${RUTA}/${cliente.partyId}/saludo`,
        { conCortesia },
      );
      if (r.canal === 'SISTEMA') {
        setMensaje({ tipo: 'ok', texto: 'Saludo enviado' });
        onListo();
      } else if (r.url) {
        window.open(r.url, '_blank', 'noopener');
        setMensaje({ tipo: 'ok', texto: 'Se abrió WhatsApp con el saludo listo para enviar' });
      }
    } catch (e) {
      const texto = e instanceof ErrorApi ? e.message : 'No se pudo enviar el saludo. Intenta de nuevo.';
      setMensaje({ tipo: 'error', texto });
    } finally {
      setCargando(false);
    }
  };

  if (!cliente.puedeSaludar) {
    return (
      <div style={{ fontSize: 12, color: '#2C4C5D', marginTop: 4 }}>
        No hay un chat abierto ni un celular registrado: no se puede saludar por ahora.
      </div>
    );
  }

  return (
    <div style={{ marginTop: 6, display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <button type="button" onClick={enviar} disabled={cargando} style={{ ...botonPrincipal, opacity: cargando ? 0.6 : 1 }}>
          {cargando ? 'Enviando…' : 'Enviar saludo'}
        </button>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minHeight: 44, fontSize: 14, color: '#0B2C3E', cursor: 'pointer' }}>
          <input type="checkbox" checked={conCortesia} onChange={(e) => setConCortesia(e.target.checked)} style={{ width: 18, height: 18 }} />
          Incluir cortesía
        </label>
      </div>
      {cliente.cortesiaEsteAnio && (
        <div style={{ fontSize: 12, color: '#2C4C5D' }}>Ya recibió su cortesía de cumpleaños este año.</div>
      )}
      {mensaje && (
        <div role={mensaje.tipo === 'error' ? 'alert' : 'status'} style={{ fontSize: 13, color: mensaje.tipo === 'error' ? '#8A1C1C' : '#2F7A45', fontWeight: 700 }}>
          {mensaje.texto}
        </div>
      )}
    </div>
  );
}

/** Editor de los dos textos del saludo. Solo ADMIN. */
function EditorMensajeSaludo() {
  const [textos, setTextos] = useState<TextosSaludo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [guardado, setGuardado] = useState(false);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    let vigente = true;
    api
      .get<TextosSaludo>(RUTA_MENSAJE)
      .then((r) => vigente && setTextos(r))
      .catch(() => vigente && setError('No se pudo cargar el mensaje del saludo.'));
    return () => {
      vigente = false;
    };
  }, []);

  const guardar = async () => {
    if (!textos) return;
    setGuardando(true);
    setError(null);
    setGuardado(false);
    try {
      const r = await api.put<TextosSaludo>(RUTA_MENSAJE, textos);
      setTextos(r);
      setGuardado(true);
    } catch (e) {
      setError(e instanceof ErrorApi ? e.message : 'No se pudo guardar. Intenta de nuevo.');
    } finally {
      setGuardando(false);
    }
  };

  if (error && !textos) return <div role="alert" style={{ fontSize: 13, color: '#8A1C1C' }}>{error}</div>;
  if (!textos) return <div role="status" style={{ fontSize: 13, color: '#2C4C5D' }}>Cargando mensaje…</div>;

  const campo = (titulo: string, clave: keyof TextosSaludo, ayuda: string) => (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13, fontWeight: 700, color: '#0B2C3E' }}>
      {titulo}
      <span style={{ fontWeight: 400, color: '#2C4C5D' }}>{ayuda}</span>
      <textarea
        value={textos[clave]}
        maxLength={MAX_TEXTO + 50}
        rows={4}
        onChange={(e) => {
          setGuardado(false);
          setTextos({ ...textos, [clave]: e.target.value });
        }}
        style={{ fontFamily: 'inherit', fontSize: 14, padding: 8, borderRadius: 10, border: '1px solid #E3D6C6' }}
      />
      <span style={{ fontWeight: 400, color: '#2C4C5D', textAlign: 'right' }}>
        {textos[clave].length} / {MAX_TEXTO}
      </span>
    </label>
  );

  return (
    <details style={{ marginTop: 12, fontSize: 14 }}>
      <summary style={{ minHeight: 44, display: 'flex', alignItems: 'center', cursor: 'pointer', fontWeight: 700, color: '#0B2C3E' }}>
        Editar mensaje del saludo
      </summary>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingTop: 6 }}>
        <p style={{ margin: 0, fontSize: 12, color: '#2C4C5D' }}>Usa {'{nombre}'} para poner el nombre de pila del cliente.</p>
        {campo('Saludo normal', 'saludo', 'Sin cortesía.')}
        {campo('Saludo con cortesía', 'saludoCortesia', 'Con la cortesía de cumpleaños (frappe de 16 oz + dona o galleta, válido solo hoy).')}
        <p style={{ margin: 0, fontSize: 12, color: '#2C4C5D' }}>
          Para saludar con anticipación (hasta 7 días antes) usa también {'{cuando}'}: pone «mañana» o «el mié 9 dic».
        </p>
        {campo('Saludo anticipado', 'anticipado', 'Antes del día, sin cortesía.')}
        {campo('Saludo anticipado con cortesía', 'anticipadoCortesia', 'Antes del día, con la cortesía válida el día del cumpleaños.')}
        {error && <div role="alert" style={{ fontSize: 13, color: '#8A1C1C' }}>{error}</div>}
        {guardado && <div role="status" style={{ fontSize: 13, color: '#2F7A45', fontWeight: 700 }}>Mensaje guardado</div>}
        <button
          type="button"
          onClick={guardar}
          disabled={guardando}
          style={{ ...botonPrincipal, alignSelf: 'flex-start', opacity: guardando ? 0.6 : 1 }}
        >
          {guardando ? 'Guardando…' : 'Guardar'}
        </button>
      </div>
    </details>
  );
}

/**
 * Clientes que cumplen años (Hoy / 7 días / Este mes). Nunca muestra edad ni fecha completa.
 * Quien da cortesías (cortesias/dar) puede saludar a quien cumple hoy; el ADMIN edita el texto del saludo.
 * `compacto`: sin el editor de mensaje (para pestañas o paneles chicos).
 */
export function ListaCumpleanosClientes({ compacto = false }: { compacto?: boolean }) {
  const { tiene, usuario } = useSesion();
  const [datos, setDatos] = useState<RespuestaClientes | null>(null);
  const [error, setError] = useState(false);
  const [periodo, setPeriodo] = useState<Periodo>('30');
  const [recargar, setRecargar] = useState(0);

  const puedeSaludar = tiene('cortesias/dar');
  const esAdmin = tieneRolUsuario(usuario, 'ADMIN');

  useEffect(() => {
    let vigente = true;
    api
      .get<RespuestaClientes>(`${RUTA}?dias=31`)
      .then((r) => {
        if (vigente && r && Array.isArray(r.proximos)) setDatos(r);
      })
      .catch(() => vigente && setError(true));
    return () => {
      vigente = false;
    };
  }, [recargar]);

  if (error) return <div role="alert" style={{ fontSize: 14, color: '#2C4C5D' }}>No se pudo cargar. Vuelve a abrir el escritorio.</div>;
  if (!datos) return <div role="status" style={{ fontSize: 14, color: '#2C4C5D' }}>Cargando…</div>;

  const p = PERIODOS.find((x) => x.id === periodo)!;
  const lista = datos.proximos.filter((c) => c.enDias <= p.dias);

  return (
    <div>
      <div role="group" aria-label="Período" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
        {PERIODOS.map((x) => (
          <button
            key={x.id}
            type="button"
            aria-pressed={periodo === x.id}
            onClick={() => setPeriodo(x.id)}
            style={{
              minHeight: 44, padding: '0 14px', borderRadius: 999, fontFamily: 'inherit', fontSize: 14, fontWeight: 700, cursor: 'pointer',
              border: '1px solid #D99E39', background: periodo === x.id ? '#D99E39' : '#FFFFFF', color: '#0B2C3E',
            }}
          >
            {x.texto}
          </button>
        ))}
      </div>
      {lista.length === 0 ? (
        <div style={{ fontSize: 14, color: '#2C4C5D' }}>{p.vacio}</div>
      ) : (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: compacto ? 4 : 6 }}>
          {lista.map((c, i) => {
            const hoy = c.enDias === 0;
            return (
              <li
                key={`${c.partyId}-${i}`}
                style={{ fontSize: 14, color: '#0B2C3E', padding: '8px 10px', borderRadius: 10, background: hoy ? '#FBF4EC' : 'transparent', border: hoy ? '1px solid #D99E39' : '1px solid transparent' }}
              >
                <b>{hoy ? '🎉 ' : ''}{c.nombre}</b>{' '}
                <span style={{ color: '#2C4C5D' }}>· {c.celular ?? 'sin celular'}</span>
                <div style={{ fontSize: 13, color: hoy ? '#0B2C3E' : '#2C4C5D', fontWeight: hoy ? 700 : 400 }}>
                  {hoy ? '¡Hoy cumple años!' : c.etiqueta} · {c.fecha}
                </div>
                {puedeSaludar && (
                  <SaludoCliente cliente={c} onListo={() => setRecargar((n) => n + 1)} />
                )}
              </li>
            );
          })}
        </ul>
      )}
      {!compacto && esAdmin && <EditorMensajeSaludo />}
    </div>
  );
}
