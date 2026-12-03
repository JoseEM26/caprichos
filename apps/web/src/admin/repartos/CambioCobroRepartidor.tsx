import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Boton } from '../../comun/Boton';
import { useEventos } from '../../comun/socket';
import { PlanPagoEditor } from '../salon/componentes/PlanPagoEditor';
import { aPlan, errorPlan, montoEfectivoPlan, nombreMedio, planInicial, type FilaPlan } from '../pedidos/planPago';
import { cambioCobroApi, TEXTO_ESTADO_CAMBIO, textoPlan, type SolicitudCambioCobro } from './cambioCobroApi';
import { ErrorApi } from '../../comun/api';
import type { PedidoReparto } from './repartosApi';

const MEDIOS_CON_CAPTURA = ['YAPE', 'PLIN', 'TRANSFERENCIA'];

/** Estados en que el repartidor puede cambiar la forma de pago: asignado (listo), en camino o ya en la puerta, y entregado del día. */
const ESTADOS_CON_CAMBIO = ['LISTO', 'EN_CAMINO', 'ENTREGADO'];
export const TEXTO_PAGO_EN_LINEA = 'Este pedido ya se pagó en línea: no se puede cambiar';

/** Día (YYYY-MM-DD) en Lima de una fecha ISO. */
const diaLima = (iso: string | Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(new Date(iso));

/** Mensaje claro para el repartidor según el código que devuelve el servidor. */
export function mensajeErrorCambioPago(err: unknown): string {
  const codigo = err instanceof ErrorApi ? err.codigo : (err as { codigo?: string })?.codigo;
  if (codigo === 'CAJA_CERRADA') return 'La caja está cerrada: avisa a Caja para que la abra';
  if (codigo === 'PAGO_CULQI_NO_EDITABLE') return TEXTO_PAGO_EN_LINEA;
  if (codigo === 'COBRO_REGISTRADO_POR_CAJA') return 'Este cobro ya lo registró Caja: avísale para que lo corrija él';
  return err instanceof Error && err.message ? err.message : 'No se pudo cambiar la forma de pago.';
}

/** Solicitud más reciente del pedido, al día con los avisos en vivo de Caja. */
export function useCambioCobro(pedidoId: string, activo = true) {
  const [vigente, setVigente] = useState<SolicitudCambioCobro | null>(null);
  const cargar = useCallback(() => {
    if (!activo) return;
    cambioCobroApi
      .vigente(pedidoId)
      .then(setVigente)
      .catch(() => setVigente(null));
  }, [pedidoId, activo]);
  useEffect(() => {
    cargar();
  }, [cargar]);
  useEventos('cambio-cobro:solicitud', (d: { pedidoId?: string }) => {
    if (!d?.pedidoId || String(d.pedidoId) === String(pedidoId)) cargar();
  });
  return { vigente, recargar: cargar, fijar: setVigente };
}

/** Estado en vivo de la última solicitud de cambio de pago (pendiente, aprobada, rechazada o autorizada). */
export function EstadoCambioCobro({ solicitud }: { solicitud: SolicitudCambioCobro | null }) {
  if (!solicitud?.estado) return null;
  const color = solicitud.estado === 'RECHAZADA' ? 'var(--cp-rust)' : solicitud.estado === 'PENDIENTE' ? 'var(--cp-orange)' : 'var(--cp-green)';
  return (
    <div
      role="status"
      data-testid="estado-cambio-cobro"
      style={{ padding: '8px 12px', borderRadius: 10, border: `1.5px solid ${color}`, background: 'var(--cp-white)', fontSize: 13, fontWeight: 700 }}
    >
      <div style={{ color }}>{TEXTO_ESTADO_CAMBIO[solicitud.estado]}</div>
      <div style={{ fontWeight: 600 }}>
        {textoPlan(solicitud.planOriginal)} → {textoPlan(solicitud.planSolicitado)}
      </div>
      {solicitud.motivo && <div style={{ fontWeight: 600 }}>Motivo: {solicitud.motivo}</div>}
    </div>
  );
}

/** Foto de la captura: cámara del celular o galería (una por medio digital). */
function CapturaMedio({ medio, monto, archivo, alElegir }: { medio: string; monto: number; archivo?: File; alElegir: (f: File | undefined) => void }) {
  const camara = useRef<HTMLInputElement>(null);
  const galeria = useRef<HTMLInputElement>(null);
  const elegido = (e: React.ChangeEvent<HTMLInputElement>) => alElegir(e.target.files?.[0]);
  const boton = { minHeight: 48, flex: 1, borderRadius: 10, border: '1.5px solid var(--cp-navy)', background: 'var(--cp-white)', color: 'var(--cp-navy)', fontWeight: 800, fontFamily: 'inherit', cursor: 'pointer' } as const;
  return (
    <div data-testid={`captura-${medio}`} style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: 8, borderRadius: 10, background: 'var(--cp-white)', border: `1.5px solid ${archivo ? 'var(--cp-green)' : 'var(--cp-line, #E3D6C6)'}` }}>
      <div style={{ fontSize: 13, fontWeight: 800 }}>
        Captura de {nombreMedio(medio)} (S/ {monto.toFixed(2)}) <span style={{ color: 'var(--cp-soft)' }}>opcional</span>
      </div>
      <div style={{ display: 'flex', gap: 6 }}>
        <button type="button" style={boton} onClick={() => camara.current?.click()}>
          Tomar foto
        </button>
        <button type="button" style={boton} onClick={() => galeria.current?.click()}>
          Galería
        </button>
      </div>
      <input ref={camara} type="file" accept="image/*" capture="environment" aria-label={`Foto de ${nombreMedio(medio)}`} hidden onChange={elegido} />
      <input ref={galeria} type="file" accept="image/*" aria-label={`Galería de ${nombreMedio(medio)}`} hidden onChange={elegido} />
      <div style={{ fontSize: 12, fontWeight: 700, color: archivo ? 'var(--cp-green)' : 'var(--cp-soft)' }}>{archivo ? `Lista: ${archivo.name}` : 'Sin captura (puedes subirla después)'}</div>
    </div>
  );
}

/**
 * Botón «Cambiar forma de pago» de la pantalla Pedido: el cliente quiere pagar distinto al llegar. El repartidor elige
 * el medio nuevo (o mixto), sube la captura de cada parte digital (opcional) y el cambio SE APLICA DE INMEDIATO, sin aprobación.
 */
export function BotonCambiarFormaPago({
  pedidoId,
  codigo,
  estado,
  totalCobrable,
  medioActual,
  solicitud,
  alEnviado,
  entregadoEn,
  pagadoEnLinea = false,
}: {
  pedidoId: string;
  codigo: string;
  estado: string;
  totalCobrable: number;
  medioActual: string;
  solicitud: SolicitudCambioCobro | null;
  /** Se llama tras cambiar: quien lo usa recarga los datos del reparto */
  alEnviado: (s: SolicitudCambioCobro) => void;
  /** Para el entregado: solo se puede cambiar el del día */
  entregadoEn?: string | null;
  /** Ya se pagó por Culqi: no se puede cambiar */
  pagadoEnLinea?: boolean;
}) {
  const [abierto, setAbierto] = useState(false);
  const [filas, setFilas] = useState<FilaPlan[]>(() => planInicial(medioActual === 'YAPE' ? 'EFECTIVO' : 'YAPE', totalCobrable));
  const [pagaCon, setPagaCon] = useState('');
  const [capturas, setCapturas] = useState<Record<string, File | undefined>>({});
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');

  const plan = useMemo(() => aPlan(filas), [filas]);
  const digitales = plan.filter((f) => MEDIOS_CON_CAPTURA.includes(f.medio));
  const falloPlan = errorPlan(totalCobrable, filas);
  const montoEf = montoEfectivoPlan(plan);
  const pagaConNum = Number(pagaCon);
  const pagaConMalo = montoEf > 0 && pagaCon !== '' && !(pagaConNum >= montoEf);
  const puedeEnviar = !falloPlan && !pagaConMalo && !ocupado;

  // Siempre visible mientras el pedido es suyo: asignado, en camino/llegó y entregado del día. Con una solicitud pendiente se ve su estado, no el botón
  if (!ESTADOS_CON_CAMBIO.includes(estado)) return null;
  if (estado === 'ENTREGADO' && entregadoEn && diaLima(entregadoEn) !== diaLima(new Date())) return null;
  if (pagadoEnLinea) {
    return (
      <div data-testid="aviso-pago-en-linea" role="status" style={{ fontSize: 13, fontWeight: 700, color: 'var(--cp-soft)' }}>
        {TEXTO_PAGO_EN_LINEA}
      </div>
    );
  }
  const pendiente = solicitud?.estado === 'PENDIENTE';

  const enviar = async () => {
    setOcupado(true);
    setError('');
    try {
      const r = await cambioCobroApi.solicitar(pedidoId, {
        plan,
        pagaCon: montoEf > 0 && pagaCon !== '' ? pagaConNum : null,
        capturas: Object.fromEntries(digitales.map((d) => [d.medio, capturas[d.medio]])),
      });
      alEnviado(r);
      setAbierto(false);
      setCapturas({});
    } catch (err) {
      setError(mensajeErrorCambioPago(err));
    } finally {
      setOcupado(false);
    }
  };

  return (
    <>
      <EstadoCambioCobro solicitud={solicitud} />
      {!pendiente && (
        <div style={{ fontSize: 12, color: 'var(--cp-soft)', lineHeight: 1.35 }}>¿El cliente paga distinto a lo previsto? Cambia el medio aquí. Las tarjetas y los Yape sin captura los revisa Caja.</div>
      )}
      {!pendiente && (
        <Boton variante="secundario" tamano="grande" data-testid="btn-cambiar-pago" onClick={() => setAbierto(true)} aria-label={`Cambiar forma de pago del pedido ${codigo}`}>
          Cambiar forma de pago
        </Boton>
      )}
      {abierto && (
        <>
          <div onClick={() => setAbierto(false)} style={{ position: 'fixed', inset: 0, zIndex: 50, background: 'rgba(11, 44, 62, 0.55)' }} />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Cambiar forma de pago"
            style={{ position: 'fixed', zIndex: 60, left: '50%', top: '50%', transform: 'translate(-50%, -50%)', width: 'min(560px, calc(100% - 24px))', maxHeight: 'calc(100% - 24px)', overflowY: 'auto', background: 'var(--cp-cream, #FBF4EC)', borderRadius: 20, padding: 18, display: 'flex', flexDirection: 'column', gap: 12, boxSizing: 'border-box' }}
          >
            <div style={{ fontWeight: 800, fontSize: 18, color: 'var(--cp-navy)' }}>Nueva forma de pago de {codigo}</div>
            <div style={{ fontSize: 13 }}>
              Total a cobrar: <strong>S/ {totalCobrable.toFixed(2)}</strong>. El cambio se aplica al instante y Caja lo ve como aviso. Si es tarjeta, o Yape/Plin/transferencia sin captura, Caja lo verificará.
            </div>
            <PlanPagoEditor canal="SIN_FILTRO" total={totalCobrable} filas={filas} onChange={setFilas} pagaCon={pagaCon} onPagaCon={setPagaCon} />
            {digitales.map((d) => (
              <CapturaMedio key={d.medio} medio={d.medio} monto={d.monto} archivo={capturas[d.medio]} alElegir={(f) => setCapturas((c) => ({ ...c, [d.medio]: f }))} />
            ))}
            {pagaConMalo && (
              <div role="alert" style={{ fontSize: 12, fontWeight: 700, color: 'var(--cp-rust)' }}>
                Con cuánto paga debe ser al menos S/ {montoEf.toFixed(2)}
              </div>
            )}
            {error && (
              <div role="alert" style={{ fontSize: 13, fontWeight: 700, color: 'var(--cp-rust)' }}>
                {error}
              </div>
            )}
            <div style={{ display: 'flex', gap: 8 }}>
              <Boton variante="secundario" onClick={() => setAbierto(false)} style={{ flex: 1 }}>
                Cancelar
              </Boton>
              <Boton data-testid="enviar-cambio-pago" cargando={ocupado} deshabilitado={!puedeEnviar} onClick={enviar} style={{ flex: 1 }}>
                Cambiar forma de pago
              </Boton>
            </div>
          </div>
        </>
      )}
    </>
  );
}

/** Botón «Cambiar forma de pago» para una tarjeta/lista de pedidos: trae solo su solicitud vigente y avisa para recargar la lista. */
export function CambioPagoDePedido({
  pedido,
  alCambiado,
}: {
  pedido: Pick<PedidoReparto, 'id' | 'codigo' | 'estado' | 'total' | 'pago_metodo' | 'entregado_en'> & { pagado_en_linea?: boolean };
  alCambiado?: () => void;
}) {
  const cambio = useCambioCobro(pedido.id, ESTADOS_CON_CAMBIO.includes(pedido.estado));
  return (
    <BotonCambiarFormaPago
      pedidoId={pedido.id}
      codigo={pedido.codigo}
      estado={pedido.estado}
      totalCobrable={Number(pedido.total)}
      medioActual={pedido.pago_metodo ?? 'EFECTIVO'}
      solicitud={cambio.vigente}
      entregadoEn={pedido.entregado_en}
      pagadoEnLinea={pedido.pagado_en_linea}
      alEnviado={(s) => {
        cambio.fijar(s);
        alCambiado?.();
      }}
    />
  );
}
