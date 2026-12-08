import { MutableRefObject, useEffect, useState } from 'react';
import { Boton } from '../../comun/Boton';
import { ErrorApi } from '../../comun/api';
import { AfpPersona, TasaAfp, guardarAfp, guardarTasaAfp, obtenerAfp } from '../asistencia/planillaApi';

const ENTRADA = { minHeight: 44, width: '100%', boxSizing: 'border-box', borderRadius: 8, border: '1.5px solid var(--cp-line)', padding: '0 8px' } as const;
/** Fracción ↔ porcentaje que se escribe (0.0155 ↔ 1.55). */
const aPct = (f: number | null | undefined) => (f === null || f === undefined ? '' : String(Math.round(f * 10000) / 100));
const aFraccion = (t: string) => (t.trim() === '' ? null : Math.round(Number(t) * 100) / 10000);

/** AFP u ONP de la persona (solo planilla MENSUAL): se descuenta sobre lo ganado del mes + asignación familiar. */
export function SeccionAfp({ partyId, deshabilitado, sucioRef }: { partyId: string; deshabilitado?: boolean; /** El modal lee aquí si hay cambios de AFP sin guardar. */ sucioRef?: MutableRefObject<boolean> }) {
  const [tasas, setTasas] = useState<TasaAfp[]>([]);
  const [codigo, setCodigo] = useState('');
  const [tipo, setTipo] = useState<AfpPersona['comisionTipo']>('FLUJO');
  const [af, setAf] = useState('');
  const [prorratear, setProrratear] = useState(true);
  const [pAporte, setPAporte] = useState('');
  const [pPrima, setPPrima] = useState('');
  const [pComision, setPComision] = useState('');
  const [sis, setSis] = useState('');
  const [verTasas, setVerTasas] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [base, setBase] = useState('');
  const actual = JSON.stringify([codigo, tipo, af, prorratear, pAporte, pPrima, pComision, sis]);
  const sucio = base !== '' && actual !== base;
  if (sucioRef) sucioRef.current = sucio;

  const cargar = (resp: { tasas: TasaAfp[]; afp: AfpPersona | null }) => {
    const r = resp ?? { tasas: [], afp: null };
    setTasas(r.tasas ?? []);
    setCodigo(r.afp?.codigo ?? '');
    setTipo(r.afp?.comisionTipo ?? 'FLUJO');
    setAf(r.afp && r.afp.asignacionFamiliar ? String(r.afp.asignacionFamiliar) : '');
    setProrratear(r.afp?.afProrratear ?? true);
    setPAporte(aPct(r.afp?.pctAporte));
    setPPrima(aPct(r.afp?.pctPrima));
    setPComision(aPct(r.afp?.pctComision));
    setSis(r.afp?.sisPct ? aPct(r.afp.sisPct) : '');
    setBase(JSON.stringify([r.afp?.codigo ?? '', r.afp?.comisionTipo ?? 'FLUJO', r.afp && r.afp.asignacionFamiliar ? String(r.afp.asignacionFamiliar) : '', r.afp?.afProrratear ?? true, aPct(r.afp?.pctAporte), aPct(r.afp?.pctPrima), aPct(r.afp?.pctComision), r.afp?.sisPct ? aPct(r.afp.sisPct) : '']));
  };

  useEffect(() => {
    let vivo = true;
    obtenerAfp(Number(partyId)).then((r) => { if (vivo) cargar(r); }).catch(() => undefined);
    return () => { vivo = false; };
  }, [partyId]);

  const guardar = async () => {
    setGuardando(true);
    setMsg(null);
    try {
      const r = await guardarAfp(Number(partyId), codigo === '' ? { codigo: null } : {
        codigo, comisionTipo: tipo, asignacionFamiliar: Number(af || 0), afProrratear: prorratear,
        pctAporte: aFraccion(pAporte), pctPrima: aFraccion(pPrima), pctComision: aFraccion(pComision), sisPct: aFraccion(sis) ?? 0,
      });
      cargar(r);
      setMsg({ ok: true, texto: codigo === '' ? 'Sin descuento de AFP.' : 'AFP guardada.' });
    } catch (e) {
      setMsg({ ok: false, texto: e instanceof ErrorApi ? e.message : 'No se pudo guardar la AFP.' });
    } finally {
      setGuardando(false);
    }
  };

  const bloqueado = deshabilitado || guardando;
  return (
    <fieldset style={{ border: '1.5px solid var(--cp-line)', borderRadius: 10, padding: 12, display: 'grid', gap: 10 }} aria-label="AFP u ONP">
      <legend style={{ fontWeight: 700, fontSize: 13 }}>AFP / ONP (planilla mensual)</legend>
      <label style={{ fontSize: 12, fontWeight: 700 }}>Sistema de pensiones
        <select value={codigo} disabled={bloqueado} onChange={(e) => setCodigo(e.target.value)} style={ENTRADA}>
          <option value="">Sin descuento</option>
          {tasas.filter((t) => t.activo && t.codigo !== 'NINGUNO').map((t) => <option key={t.codigo} value={t.codigo}>{t.nombre}</option>)}
        </select>
      </label>
      {codigo !== '' && (
        <>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <label style={{ flex: '1 1 140px', fontSize: 12, fontWeight: 700 }}>Comisión
              <select value={tipo} disabled={bloqueado} onChange={(e) => setTipo(e.target.value as AfpPersona['comisionTipo'])} style={ENTRADA}>
                <option value="FLUJO">Sobre el flujo (variable)</option>
                <option value="MIXTA">Mixta</option>
              </select>
            </label>
            <label style={{ flex: '1 1 140px', fontSize: 12, fontWeight: 700 }}>Asignación familiar (S/)
              <input type="number" inputMode="decimal" min="0" step="any" value={af} disabled={bloqueado} onChange={(e) => setAf(e.target.value)} style={ENTRADA} />
            </label>
          </div>
          <label style={{ fontSize: 13, display: 'flex', gap: 8, alignItems: 'center', minHeight: 44 }}>
            <input type="checkbox" checked={prorratear} disabled={bloqueado} onChange={(e) => setProrratear(e.target.checked)} />
            Prorratear la asignación familiar según lo ganado
          </label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            {([['Aporte propio (%)', pAporte, setPAporte], ['Seguro propio (%)', pPrima, setPPrima], ['Comisión propia (%)', pComision, setPComision], ['SIS empleador (%)', sis, setSis]] as const).map(([et, v, set]) => (
              <label key={et} style={{ flex: '1 1 120px', fontSize: 12, fontWeight: 700 }}>{et}
                <input type="number" inputMode="decimal" min="0" step="any" value={v} disabled={bloqueado} onChange={(e) => set(e.target.value)} style={ENTRADA} />
              </label>
            ))}
          </div>
          <small style={{ color: 'var(--cp-soft)' }}>Los porcentajes propios reemplazan a la tabla (vacío = usar la tabla). El SIS lo paga el empleador: solo se informa, no se descuenta.</small>
        </>
      )}
      <div>
        <Boton type="button" variante="secundario" disabled={bloqueado} onClick={() => void guardar()}>Guardar AFP</Boton>
        {sucio && <small style={{ marginLeft: 8, color: 'var(--cp-rust)', fontWeight: 700 }}>Cambios sin guardar</small>}
        <button type="button" onClick={() => setVerTasas((v) => !v)} style={{ marginLeft: 8, minHeight: 44, background: 'none', border: 'none', color: 'var(--cp-navy)', fontWeight: 700, cursor: 'pointer', textDecoration: 'underline' }}>
          {verTasas ? 'Ocultar tasas' : 'Ver y editar tasas'}
        </button>
      </div>
      {msg && <div role={msg.ok ? 'status' : 'alert'} style={{ fontWeight: 700, fontSize: 13, color: msg.ok ? 'var(--cp-green)' : 'var(--cp-rust)' }}>{msg.texto}</div>}
      {verTasas && <TablaTasas tasas={tasas} alCambiar={setTasas} bloqueado={bloqueado} />}
      <small style={{ color: 'var(--cp-soft)' }}>Solo se descuenta en planilla mensual y a quien tenga una AFP aquí. Confirma las tasas con el contador.</small>
    </fieldset>
  );
}

function TablaTasas({ tasas, alCambiar, bloqueado }: { tasas: TasaAfp[]; alCambiar: (t: TasaAfp[]) => void; bloqueado: boolean }) {
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      {tasas.filter((t) => t.codigo !== 'NINGUNO').map((t) => <FilaTasa key={t.codigo} tasa={t} alGuardar={alCambiar} bloqueado={bloqueado} />)}
    </div>
  );
}

function FilaTasa({ tasa, alGuardar, bloqueado }: { tasa: TasaAfp; alGuardar: (t: TasaAfp[]) => void; bloqueado: boolean }) {
  const [v, setV] = useState({ aporte: aPct(tasa.aporte), comisionFlujo: aPct(tasa.comisionFlujo), comisionMixta: aPct(tasa.comisionMixta), prima: aPct(tasa.prima) });
  const [msg, setMsg] = useState('');
  const campos = [['aporte', 'Aporte %'], ['comisionFlujo', 'Com. flujo %'], ['comisionMixta', 'Com. mixta %'], ['prima', 'Seguro %']] as const;
  const guardar = async () => {
    try {
      alGuardar(await guardarTasaAfp(tasa.codigo, {
        aporte: aFraccion(v.aporte) ?? 0, comisionFlujo: aFraccion(v.comisionFlujo) ?? 0, comisionMixta: aFraccion(v.comisionMixta) ?? 0, prima: aFraccion(v.prima) ?? 0, activo: tasa.activo,
      }));
      setMsg('Guardada');
    } catch (e) {
      setMsg(e instanceof ErrorApi ? e.message : 'No se pudo guardar');
    }
  };
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'end' }}>
      <strong style={{ flex: '1 1 100%', fontSize: 12 }}>{tasa.nombre}</strong>
      {campos.map(([k, et]) => (
        <label key={k} style={{ flex: '1 1 80px', fontSize: 11, fontWeight: 700 }}>{et}
          <input aria-label={`${et} ${tasa.nombre}`} type="number" min="0" step="any" value={v[k]} disabled={bloqueado} onChange={(e) => setV({ ...v, [k]: e.target.value })} style={ENTRADA} />
        </label>
      ))}
      <Boton type="button" variante="secundario" disabled={bloqueado} onClick={() => void guardar()}>Guardar</Boton>
      {msg && <small role="status">{msg}</small>}
    </div>
  );
}
