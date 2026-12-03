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

type Dialogo = { fila: CobroPorVerificar; accion: AccionVerificacion } | null;

const TITULO: Record<AccionVerificacion, string> = { CONFIRMAR: 'Confirmar cobro', CORREGIR: 'Corregir el medio real', RECHAZAR: 'Rechazar cobro' };

/**
 * Banda «VERIFICAR COBRO» de Caja: deliveries cobrados por el repartidor con tarjeta (siempre) o con Yape, Plin o transferencia
 * sin captura legible. Caja los confirma (con n.º de lote u operación), corrige el medio real o los rechaza (vuelven a efectivo).
 */
export function PanelVerificarCobro({ pendientes, alResolver }: { pendientes: CobroPorVerificar[]; alResolver?: () => void }) {
  const [dialogo, setDialogo] = useState<Dialogo>(null);
  const [nota, setNota] = useState('');
  const [medioReal, setMedioReal] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');

  if (pendientes.length === 0) return null;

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
    <section data-testid="panel-verificar-cobro" aria-label="Verificar cobro" style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 10, background: '#FDE8E8', border: '1.5px solid var(--cp-rust, #C4412B)', borderRadius: 12 }}>
      <div style={{ fontWeight: 800, fontSize: 14, color: 'var(--cp-rust, #C4412B)' }}>VERIFICAR COBRO ({pendientes.length})</div>
      <div style={{ fontSize: 12 }}>Delivery cobrado por el repartidor: contrasta con el POS (tarjeta) o con la captura (Yape, Plin, transferencia).</div>
      {pendientes.map((f) => (
        <article key={f.id} data-testid="verificar-cobro-fila" aria-label={`Verificar cobro del pedido ${f.codigo}`} style={{ background: '#fff', borderRadius: 10, padding: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ fontSize: 13 }}>
            <strong>{f.codigo}</strong> · {f.cliente || 'Cliente'} · lo cobró {f.repartidor ?? 'el repartidor'}
          </div>
          <div style={{ fontSize: 13 }}>
            Declarado: <strong>{nombreMedio(f.medio)} {soles(f.monto)}</strong>
            {f.sinCaptura && <span data-testid="sin-captura" style={{ marginLeft: 6, fontWeight: 800, color: 'var(--cp-rust, #C4412B)' }}>Falta la captura</span>}
            {f.motivo === 'TARJETA' && <span style={{ marginLeft: 6, color: 'var(--cp-soft, #2C4C5D)' }}>Tarjeta: se contrasta con el lote del POS</span>}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Boton tamano="pequeno" onClick={() => abrir(f, 'CONFIRMAR')}>Confirmar</Boton>
            <Boton variante="secundario" tamano="pequeno" onClick={() => abrir(f, 'CORREGIR')}>Corregir medio</Boton>
            <Boton variante="secundario" tamano="pequeno" onClick={() => abrir(f, 'RECHAZAR')}>Rechazar</Boton>
          </div>
        </article>
      ))}

      {dialogo && (
        <div role="dialog" aria-label={TITULO[dialogo.accion]} style={{ position: 'fixed', inset: 0, zIndex: 70, background: 'rgba(11,44,62,.55)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ background: 'var(--cp-cream, #FBF4EC)', borderRadius: 16, padding: 16, width: 'min(420px, calc(100% - 24px))', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ fontWeight: 800 }}>
              {TITULO[dialogo.accion]} de {dialogo.fila.codigo} ({nombreMedio(dialogo.fila.medio)} {soles(dialogo.fila.monto)})
            </div>
            {dialogo.accion === 'RECHAZAR' && <div style={{ fontSize: 12 }}>El cobro no existió: el monto vuelve a Efectivo y el repartidor lo debe entregar en su liquidación.</div>}
            {dialogo.accion === 'CORREGIR' && (
              <label style={{ fontSize: 12, fontWeight: 700 }}>
                Medio real
                <select aria-label="Medio real" value={medioReal} onChange={(e) => setMedioReal(e.target.value)} style={{ width: '100%', minHeight: 40, marginTop: 4, borderRadius: 10, border: '1.5px solid var(--cp-line, #E3D6C6)', padding: '0 10px', boxSizing: 'border-box' }}>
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
              <input aria-label="Nota" value={nota} maxLength={160} onChange={(e) => setNota(e.target.value)} style={{ width: '100%', minHeight: 40, marginTop: 4, borderRadius: 10, border: '1.5px solid var(--cp-line, #E3D6C6)', padding: '0 10px', boxSizing: 'border-box' }} />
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
              <Boton data-testid="enviar-verificacion" cargando={ocupado} deshabilitado={falta} onClick={enviar} style={{ flex: 1 }}>
                {dialogo.accion === 'CONFIRMAR' ? 'Confirmar' : dialogo.accion === 'CORREGIR' ? 'Corregir' : 'Rechazar'}
              </Boton>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

/** «Por verificar: S/ X» por medio, para el cierre. Sin pendientes no pinta nada. No cambia ningún total. */
export function ResumenPorVerificar({ porVerificar }: { porVerificar?: PorVerificarCierre | null }) {
  if (!porVerificar || !(porVerificar.total > 0)) return null;
  const medios = (['yape', 'plin', 'transferencia', 'tarjeta'] as const).filter((m) => porVerificar[m] > 0);
  return (
    <div data-testid="resumen-por-verificar" role="status" style={{ padding: '8px 12px', borderRadius: 10, border: '1.5px solid var(--cp-orange, #E08A1E)', background: 'var(--cp-white, #fff)', fontSize: 13 }}>
      <strong>Por verificar: {soles(porVerificar.total)}</strong>{' '}
      <span>
        ({medios.map((m) => `${nombreMedio(m.toUpperCase())} ${soles(porVerificar[m])}`).join(' · ')}). Ya cuenta en su medio; confirma abajo con el POS o la captura.
      </span>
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
        pendientes={pendientes}
        alResolver={() => {
          recargar();
          alResolver?.();
        }}
      />
    </>
  );
}
