import { useCallback, useEffect, useState } from 'react';
import { Boton } from '../../comun/Boton';
import { useEventos } from '../../comun/socket';
import { nombreMedio } from './planPago';
import { verificarCobroApi, type AccionVerificacion, type CobroPorVerificar, type PorVerificarCierre } from '../repartos/cambioCobroApi';

const MEDIOS_REALES = ['EFECTIVO', 'YAPE', 'PLIN', 'TRANSFERENCIA', 'TARJETA'];
const soles = (n: number) => `S/ ${Number(n).toFixed(2)}`;

/** Alertas «VERIFICAR COBRO» pendientes, al día con el socket. `activo` false = no consulta (sin permiso). */
export function useCobrosPorVerificar(activo = true) {
  const [pendientes, setPendientes] = useState<CobroPorVerificar[]>([]);
  const cargar = useCallback(() => {
    if (!activo) return;
    verificarCobroApi
      .pendientes()
      .then((r) => setPendientes(Array.isArray(r) ? r : []))
      .catch(() => setPendientes([]));
  }, [activo]);
  useEffect(() => {
    cargar();
  }, [cargar]);
  useEventos('cobro-verificar:resuelto', cargar);
  useEventos('cambio-cobro:solicitud', cargar);
  useEventos('pedido:pago', cargar);
  return { pendientes, recargar: cargar };
}

const MIN = 60_000;
/** Antigüedad legible y color de urgencia: <1 h tranquilo, 1–4 h naranja, más rojo. */
function urgencia(creadoEn: string) {
  const min = Math.max(0, Math.floor((Date.now() - new Date(creadoEn).getTime()) / MIN));
  if (Number.isNaN(min)) return { texto: '', color: 'var(--cp-line, #E3D6C6)' };
  const texto = min < 1 ? 'Recién' : min < 60 ? `Hace ${min} min` : min < 1440 ? `Hace ${Math.floor(min / 60)} h` : `Hace ${Math.floor(min / 1440)} d`;
  return { texto, color: min < 60 ? 'var(--cp-soft, #2C4C5D)' : min < 240 ? 'var(--cp-orange, #E67929)' : 'var(--cp-rust, #C4412B)' };
}

/** Por qué salió la alerta, en palabras simples. */
function motivoTexto(f: CobroPorVerificar) {
  return f.motivo === 'TARJETA'
    ? 'Pagó con tarjeta: compáralo con el voucher del POS.'
    : `Dijo ${nombreMedio(f.medio)} pero no hay captura legible: pídela o verifica en la app del banco.`;
}

/** Qué pasa con el dinero si se toma la acción (se lee antes de confirmar). */
function consecuencia(a: AccionVerificacion, f: CobroPorVerificar) {
  const m = `${nombreMedio(f.medio)} ${soles(f.monto)}`;
  if (a === 'CONFIRMAR') return `Confirmar: el cobro de ${m} queda como válido y sale de «por verificar». Escribe el n.º de lote del POS o de operación.`;
  if (a === 'CORREGIR') return `Corregir: el monto de ${soles(f.monto)} pasa de ${nombreMedio(f.medio)} al medio real que elijas.`;
  return 'Rechazar: el cobro no existió. El monto vuelve a Efectivo y el repartidor lo debe entregar en su liquidación.';
}

type Dialogo = { fila: CobroPorVerificar; accion: AccionVerificacion } | null;

const TITULO: Record<AccionVerificacion, string> = { CONFIRMAR: 'Confirmar cobro', CORREGIR: 'Corregir el medio real', RECHAZAR: 'Rechazar cobro' };

/**
 * Banda «VERIFICAR COBRO» de Caja: deliveries cobrados por el repartidor con tarjeta (siempre) o con Yape, Plin o transferencia
 * sin captura legible. Caja los confirma (con n.º de lote u operación), corrige el medio real o los rechaza (vuelven a efectivo).
 */
export function PanelVerificarCobro({ pendientes, alResolver, conVacio = false }: { pendientes: CobroPorVerificar[]; alResolver?: () => void; /** Pinta «No hay cobros por verificar» en vez de nada (para el cierre) */ conVacio?: boolean }) {
  const [dialogo, setDialogo] = useState<Dialogo>(null);
  const [nota, setNota] = useState('');
  const [medioReal, setMedioReal] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');

  if (pendientes.length === 0)
    return conVacio ? (
      <div data-testid="verificar-cobro-vacio" role="status" style={{ fontSize: 13, fontWeight: 700, color: 'var(--cp-green, #2E7D4F)' }}>
        No hay cobros por verificar. Todo al día.
      </div>
    ) : null;

  const abrir = (fila: CobroPorVerificar, accion: AccionVerificacion) => {
    setDialogo({ fila, accion });
    setNota('');
    setMedioReal('');
    setError('');
  };
  const cerrar = () => setDialogo(null);

  const notaMinima = dialogo?.accion === 'CONFIRMAR' ? 3 : 0;
  const falta = !dialogo || nota.trim().length < notaMinima || (dialogo.accion === 'CORREGIR' && !medioReal);

  const enviar = async () => {
    if (!dialogo) return;
    setOcupado(true);
    setError('');
    try {
      await verificarCobroApi.resolver(dialogo.fila.id, {
        accion: dialogo.accion,
        ...(nota.trim() ? { nota: nota.trim() } : {}),
        ...(dialogo.accion === 'CORREGIR' ? { medioReal } : {}),
      });
      cerrar();
      alResolver?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo resolver la alerta.');
    } finally {
      setOcupado(false);
    }
  };

  return (
    <section data-testid="panel-verificar-cobro" aria-label="Verificar cobro" style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 10, background: 'var(--cp-white, #fff)', border: '1.5px solid var(--cp-rust, #C4412B)', borderLeftWidth: 6, borderRadius: 12, boxSizing: 'border-box', maxWidth: '100%', color: 'var(--cp-navy, #0B2C3E)' }}>
      <div style={{ fontWeight: 800, fontSize: 14, color: 'var(--cp-rust, #C4412B)' }}>VERIFICAR COBRO ({pendientes.length})</div>
      <div style={{ fontSize: 13, lineHeight: 1.35 }}>
        <strong>Qué pasó:</strong> el repartidor cobró en la puerta y falta comprobarlo. <strong>Qué hacer:</strong> mira cada cobro y toca Confirmar, Corregir medio o Rechazar.
        {' '}Mientras esté pendiente, el monto cuenta en el cierre como «por verificar» y el repartidor sigue debiendo su efectivo.
      </div>
      {pendientes.map((f) => {
        const t = urgencia(f.creadoEn);
        return (
          <article key={f.id} data-testid="verificar-cobro-fila" aria-label={`Verificar cobro del pedido ${f.codigo}`} style={{ background: 'var(--cp-cream, #FBF4EC)', border: `1.5px solid ${t.color}`, borderRadius: 10, padding: 10, display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', fontSize: 13, alignItems: 'baseline' }}>
              <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                <strong>{f.codigo}</strong> · {f.cliente || 'Cliente'} · lo cobró <strong>{f.repartidor ?? 'el repartidor'}</strong>
              </span>
              <span data-testid="verificar-antiguedad" style={{ fontWeight: 800, color: t.color }}>{t.texto}</span>
            </div>
            <div style={{ fontSize: 15 }}>
              Dijo: <strong>{nombreMedio(f.medio)} {soles(f.monto)}</strong>
              {f.sinCaptura && <span data-testid="sin-captura" style={{ marginLeft: 6, fontSize: 12, fontWeight: 800, color: 'var(--cp-rust, #C4412B)' }}>Falta la captura</span>}
            </div>
            <div data-testid="verificar-motivo" style={{ fontSize: 13, fontWeight: 700, color: 'var(--cp-orange, #E67929)' }}>{motivoTexto(f)}</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Boton tamano="pequeno" onClick={() => abrir(f, 'CONFIRMAR')}>Confirmar</Boton>
              <Boton variante="secundario" tamano="pequeno" onClick={() => abrir(f, 'CORREGIR')}>Corregir medio</Boton>
              <Boton variante="secundario" tamano="pequeno" onClick={() => abrir(f, 'RECHAZAR')}>Rechazar</Boton>
            </div>
          </article>
        );
      })}

      {dialogo && (
        <div onClick={cerrar} style={{ position: 'fixed', inset: 0, zIndex: 70, background: 'rgba(11,44,62,.55)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div role="dialog" aria-modal="true" aria-label={TITULO[dialogo.accion]} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.key === 'Escape' && cerrar()} style={{ background: 'var(--cp-cream, #FBF4EC)', color: 'var(--cp-navy, #0B2C3E)', borderRadius: 16, padding: 16, width: 'min(420px, calc(100% - 24px))', maxHeight: 'calc(100% - 24px)', overflowY: 'auto', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ fontWeight: 800 }}>
              {TITULO[dialogo.accion]} de {dialogo.fila.codigo} ({nombreMedio(dialogo.fila.medio)} {soles(dialogo.fila.monto)})
            </div>
            <div data-testid="consecuencia" style={{ fontSize: 13, lineHeight: 1.35, padding: 8, borderRadius: 8, background: 'var(--cp-white, #fff)', border: '1px solid var(--cp-line, #E3D6C6)' }}>
              {consecuencia(dialogo.accion, dialogo.fila)}
            </div>
            {dialogo.accion === 'CORREGIR' && (
              <label style={{ fontSize: 12, fontWeight: 700 }}>
                Medio real
                <select aria-label="Medio real" value={medioReal} onChange={(e) => setMedioReal(e.target.value)} style={{ width: '100%', minHeight: 44, marginTop: 4, borderRadius: 10, border: '1.5px solid var(--cp-line, #E3D6C6)', padding: '0 10px', boxSizing: 'border-box' }}>
                  <option value="">Elige el medio</option>
                  {MEDIOS_REALES.filter((m) => m !== dialogo.fila.medio).map((m) => (
                    <option key={m} value={m}>
                      {nombreMedio(m)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label style={{ fontSize: 12, fontWeight: 700 }}>
              {dialogo.accion === 'CONFIRMAR' ? 'N.º de lote u operación (obligatorio)' : 'Nota (opcional)'}
              <input aria-label="Nota" autoFocus={dialogo.accion !== 'RECHAZAR'} value={nota} maxLength={160} placeholder={dialogo.accion === 'CONFIRMAR' ? 'Ej.: lote 4471' : ''} onChange={(e) => setNota(e.target.value)} style={{ width: '100%', minHeight: 44, marginTop: 4, borderRadius: 10, border: '1.5px solid var(--cp-line, #E3D6C6)', padding: '0 10px', boxSizing: 'border-box' }} />
            </label>
            {error && (
              <div role="alert" style={{ fontSize: 12, fontWeight: 700, color: 'var(--cp-rust, #C4412B)' }}>
                {error}
              </div>
            )}
            <div style={{ display: 'flex', gap: 8 }}>
              <Boton variante="secundario" onClick={cerrar} style={{ flex: 1 }}>
                Cancelar
              </Boton>
              <Boton data-testid="enviar-verificacion" variante={dialogo.accion === 'RECHAZAR' ? 'peligro' : 'primario'} cargando={ocupado} deshabilitado={falta} onClick={enviar} style={{ flex: 1 }}>
                {dialogo.accion === 'CONFIRMAR' ? 'Confirmar' : dialogo.accion === 'CORREGIR' ? 'Corregir' : 'Rechazar'}
              </Boton>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

/** «Por verificar: S/ X» por medio, para el cierre, con ayuda (?). Sin pendientes no pinta nada. No cambia ningún total. */
export function ResumenPorVerificar({ porVerificar }: { porVerificar?: PorVerificarCierre | null }) {
  const [ayuda, setAyuda] = useState(false);
  if (!porVerificar || !(porVerificar.total > 0)) return null;
  const medios = (['yape', 'plin', 'transferencia', 'tarjeta'] as const).filter((m) => porVerificar[m] > 0);
  return (
    <div data-testid="resumen-por-verificar" role="status" style={{ padding: '8px 12px', borderRadius: 10, border: '1.5px solid var(--cp-orange, #E67929)', background: 'var(--cp-white, #fff)', color: 'var(--cp-navy, #0B2C3E)', fontSize: 13, maxWidth: '100%', boxSizing: 'border-box' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        <strong>Por verificar: {soles(porVerificar.total)}</strong>
        <button type="button" aria-label="¿Qué significa «Por verificar»?" aria-expanded={ayuda} onClick={() => setAyuda((v) => !v)} style={{ minWidth: 44, minHeight: 44, margin: '-10px 0', borderRadius: 22, border: 'none', background: 'transparent', color: 'var(--cp-orange, #E67929)', fontWeight: 800, fontSize: 16, cursor: 'pointer' }}>
          (?)
        </button>
      </div>
      <div>{medios.map((m) => `${nombreMedio(m.toUpperCase())} ${soles(porVerificar[m])}`).join(' · ')}</div>
      {ayuda && (
        <div data-testid="ayuda-por-verificar" style={{ marginTop: 4, lineHeight: 1.35 }}>
          Son cobros de delivery que el repartidor dice haber recibido, pero aún no se comprueban con el POS o la captura. El cierre ya los cuenta en su medio; conviene resolverlos (abajo) antes de cerrar la caja.
        </div>
      )}
    </div>
  );
}

/** Bloque para el cierre: resumen por medio + la lista con las tres acciones (se recarga solo y avisa al cierre). */
export function BloqueVerificarCobro({ porVerificar, activo = true, alResolver }: { porVerificar?: PorVerificarCierre | null; activo?: boolean; alResolver?: () => void }) {
  const { pendientes, recargar } = useCobrosPorVerificar(activo);
  return (
    <>
      <ResumenPorVerificar porVerificar={porVerificar} />
      <PanelVerificarCobro
        conVacio={activo}
        pendientes={pendientes}
        alResolver={() => {
          recargar();
          alResolver?.();
        }}
      />
    </>
  );
}
