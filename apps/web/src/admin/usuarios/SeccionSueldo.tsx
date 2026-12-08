import { MutableRefObject, useEffect, useState } from 'react';
import { Boton } from '../../comun/Boton';
import { ErrorApi } from '../../comun/api';
import { ETIQUETA_METODO, guardarSueldo, MEDIOS_PAGO, MetodoValorHora, Modalidad, obtenerSueldo, SueldoHistorial, soles, sueldoEquivalente } from '../asistencia/planillaApi';

const DIAS_DESCANSO: Array<[number, string]> = [[1, 'Lun'], [2, 'Mar'], [3, 'Mié'], [4, 'Jue'], [5, 'Vie'], [6, 'Sáb'], [0, 'Dom']];
const fechaCorta = (iso: string) => iso.split('-').reverse().join('/');
const ordenar = (a: number[]) => Array.from(new Set(a)).sort((x, y) => x - y);

const ENTRADA = { minHeight: 44, width: '100%', boxSizing: 'border-box', borderRadius: 8, border: '1.5px solid var(--cp-line)', padding: '0 8px' } as const;

/** Sueldo de la persona (solo ADMIN): modalidad, monto, cómo se calcula el valor hora y a dónde se le paga. */
export function SeccionSueldo({ partyId, deshabilitado, celularSugerido, guardarRef, sucioRef }: { partyId: string; /** El modal lee aquí si hay cambios de sueldo sin guardar. */ sucioRef?: MutableRefObject<boolean>; deshabilitado?: boolean; /** El modal lo llama con su botón principal: guarda el sueldo si hubo cambios (true = guardado o sin cambios). */ guardarRef?: MutableRefObject<(() => Promise<boolean>) | null>; /** Celular (9 dígitos) que el admin acaba de escribir en el modal y aún no guarda; tiene prioridad sobre el guardado. */ celularSugerido?: string | null }) {
  const [modalidad, setModalidad] = useState<Modalidad>('MENSUAL');
  const [monto, setMonto] = useState('');
  const [metodo, setMetodo] = useState<MetodoValorHora>('DIAS_HORAS');
  const [diasMes, setDiasMes] = useState('');
  const [horasDia, setHorasDia] = useState('');
  const [tarifa, setTarifa] = useState('');
  const [horasExtra, setHorasExtra] = useState('');
  const [descansos, setDescansos] = useState<number[]>([]);
  // Descanso fijo por período (como el Excel): N días × H horas; vacío = se usan los días de la semana
  const [fijoDias, setFijoDias] = useState('');
  const [fijoHoras, setFijoHoras] = useState('');
  const [pagoCelular, setPagoCelular] = useState('');
  const [pagoMedio, setPagoMedio] = useState('');
  const [celularGuardado, setCelularGuardado] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [vigenteDesde, setVigenteDesde] = useState('');
  /** El servidor avisó: el período anterior sigue sin pagar y el cambio rige solo desde `desde`. */
  const [aviso, setAviso] = useState<{ desde: string; anteriorDesde: string; anteriorHasta: string } | null>(null);
  const [historial, setHistorial] = useState<SueldoHistorial[]>([]);
  // Foto de lo guardado para saber si hay cambios sin guardar
  const [base, setBase] = useState('');

  useEffect(() => {
    let vivo = true;
    obtenerSueldo(Number(partyId))
      .then((r) => {
        if (!vivo) return;
        setCelularGuardado(r.celularUsuario ?? '');
        setHistorial(r.historial ?? []);
        if (!r.sueldo) return;
        setMetodo(r.sueldo.metodo ?? 'PROGRAMADAS');
        setDiasMes(r.sueldo.diasMes ? String(r.sueldo.diasMes) : '');
        setHorasDia(r.sueldo.horasDia ? String(r.sueldo.horasDia) : '');
        setTarifa(r.sueldo.tarifaHora ? String(r.sueldo.tarifaHora) : '');
        setHorasExtra(r.sueldo.horasExtraDesde ? String(r.sueldo.horasExtraDesde) : '');
        setDescansos(ordenar(r.sueldo.descansosPagados ?? []));
        setFijoDias(r.sueldo.descansoFijoDias ? String(r.sueldo.descansoFijoDias) : '');
        setFijoHoras(r.sueldo.descansoFijoHoras ? String(r.sueldo.descansoFijoHoras) : '');
        setPagoCelular(r.pago?.celular ?? '');
        setPagoMedio(r.pago?.medio ?? '');
        setModalidad(r.sueldo.modalidad);
        setMonto(String(r.sueldo.modalidad === 'SEMANAL' ? r.sueldo.semanal : r.sueldo.mensual));
        setBase(JSON.stringify([r.sueldo.modalidad, String(r.sueldo.modalidad === 'SEMANAL' ? r.sueldo.semanal : r.sueldo.mensual), r.sueldo.metodo ?? 'PROGRAMADAS',
          r.sueldo.diasMes ? String(r.sueldo.diasMes) : '', r.sueldo.horasDia ? String(r.sueldo.horasDia) : '', r.sueldo.tarifaHora ? String(r.sueldo.tarifaHora) : '', r.sueldo.horasExtraDesde ? String(r.sueldo.horasExtraDesde) : '', ordenar(r.sueldo.descansosPagados ?? []), r.sueldo.descansoFijoDias ? String(r.sueldo.descansoFijoDias) : '', r.sueldo.descansoFijoHoras ? String(r.sueldo.descansoFijoHoras) : '', r.pago?.celular ?? '', r.pago?.medio ?? '', '']));
      })
      .catch(() => undefined);
    return () => { vivo = false; };
  }, [partyId]);

  const sugerido = (celularSugerido || celularGuardado || '').replace(/\D/g, '');
  const mostrarSugerencia = sugerido.length === 9 && pagoCelular.replace(/\D/g, '') !== sugerido;

  const porHora = metodo === 'TARIFA_HORA';
  const n = porHora ? 0 : Number(monto);
  const t = Number(tarifa);
  const valido = porHora ? t > 0 : monto !== '' && Number.isFinite(n) && n >= 0;
  const eq = valido && !porHora ? sueldoEquivalente(modalidad, n) : null;
  // Referencia: lo mismo que calcula el servidor (mensual ÷ días ÷ horas)
  const vhRef = metodo === 'DIAS_HORAS' && eq ? eq.mensual / (Number(diasMes) > 0 ? Number(diasMes) : 24) / (Number(horasDia) > 0 ? Number(horasDia) : 9) : null;

  const actual = JSON.stringify([modalidad, monto, metodo, diasMes, horasDia, tarifa, horasExtra, ordenar(descansos), fijoDias, fijoHoras, pagoCelular, pagoMedio, vigenteDesde]);
  const sucio = actual !== base;
  if (sucioRef) sucioRef.current = sucio;

  const sinUmbral = horasExtra.trim() === '';
  const he = Number(horasExtra);
  const errorExtra = horasExtra.trim() === '' ? null
    : !Number.isFinite(he) || he < 1 || he > 744 ? 'Las horas extra desde deben estar entre 1 y 744.'
      : Math.round(he * 10) / 10 !== he ? 'Las horas extra desde admiten un solo decimal (por ejemplo 240 o 48,5).' : null;

  const guardar = async (confirmado: { vigenteDesde?: string; soloDesdeHoy?: boolean } = {}): Promise<boolean> => {
    if (errorExtra) { setMsg({ ok: false, texto: errorExtra }); return false; }
    setGuardando(true);
    setMsg(null);
    setAviso(null);
    try {
      await guardarSueldo(Number(partyId), modalidad, n, {
        metodo,
        diasMes: diasMes ? Number(diasMes) : null,
        horasDia: horasDia ? Number(horasDia) : null,
        tarifaHora: porHora ? t : null,
        horasExtraDesde: horasExtra.trim() === '' ? null : he,
        descansosPagados: sinUmbral ? [] : ordenar(descansos),
        descansoFijoDias: sinUmbral || !fijoDias ? null : Number(fijoDias),
        descansoFijoHoras: sinUmbral || !fijoHoras ? null : Number(fijoHoras),
        pagoCelular: pagoCelular.trim(),
        pagoMedio,
        ...(confirmado.vigenteDesde || vigenteDesde ? { vigenteDesde: confirmado.vigenteDesde ?? vigenteDesde } : {}),
        ...(confirmado.soloDesdeHoy ? { soloDesdeHoy: true } : {}),
      });
      setVigenteDesde('');
      setBase(JSON.stringify([modalidad, monto, metodo, diasMes, horasDia, tarifa, horasExtra, ordenar(descansos), fijoDias, fijoHoras, pagoCelular, pagoMedio, '']));
      obtenerSueldo(Number(partyId)).then((r) => setHistorial(r.historial ?? [])).catch(() => undefined);
      setMsg({ ok: true, texto: 'Sueldo guardado.' });
      return true;
    } catch (e) {
      if (e instanceof ErrorApi && e.codigo === 'PERIODO_ANTERIOR_ABIERTO') {
        const d = (e.detalles ?? {}) as { desde?: string; anteriorDesde?: string; anteriorHasta?: string };
        if (d.desde && d.anteriorDesde && d.anteriorHasta) {
          setAviso({ desde: d.desde, anteriorDesde: d.anteriorDesde, anteriorHasta: d.anteriorHasta });
          return false;
        }
      }
      setMsg({ ok: false, texto: (e as any)?.message || 'No se pudo guardar el sueldo.' });
      return false;
    } finally {
      setGuardando(false);
    }
  };
  if (guardarRef) {
    guardarRef.current = async () => {
      if (!sucio) return true;
      if (errorExtra) { setMsg({ ok: false, texto: errorExtra }); return false; }
      if (!valido) { setMsg({ ok: false, texto: porHora ? 'Escribe la tarifa por hora para guardar el sueldo.' : 'Escribe el monto para guardar el sueldo.' }); return false; }
      return guardar();
    };
  }

  const avisoPeriodoAnterior = aviso && (
    <div role="alert" style={{ border: '1.5px solid var(--cp-orange)', borderRadius: 10, padding: 10, display: 'grid', gap: 8, fontSize: 13 }}>
      <strong>Este cambio rige desde el {fechaCorta(aviso.desde)}.</strong>
      <span>El período anterior ({fechaCorta(aviso.anteriorDesde)} al {fechaCorta(aviso.anteriorHasta)}) todavía no está pagado y seguiría con la regla anterior. ¿Lo aplicas también a ese período?</span>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <Boton onClick={() => { void guardar({ vigenteDesde: aviso.anteriorDesde }); }}>Sí, aplicar también al período anterior</Boton>
        <Boton variante="secundario" onClick={() => { void guardar({ soloDesdeHoy: true }); }}>No, solo desde el {fechaCorta(aviso.desde)}</Boton>
      </div>
    </div>
  );

  return (
    <fieldset style={{ border: '1px solid var(--cp-line)', borderRadius: 12, padding: 12, display: 'grid', gap: 10, margin: 0 }}>
      <legend style={{ fontWeight: 800, fontSize: 14 }}>Sueldo (planilla)</legend>
      <label style={{ fontSize: 12, fontWeight: 700 }}>
        Valor hora
        <select value={metodo} disabled={deshabilitado || guardando} onChange={(e) => setMetodo(e.target.value as MetodoValorHora)} style={ENTRADA}>
          {(Object.keys(ETIQUETA_METODO) as MetodoValorHora[]).map((m) => <option key={m} value={m}>{ETIQUETA_METODO[m]}</option>)}
        </select>
      </label>
      {metodo === 'DIAS_HORAS' && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <label style={{ flex: '1 1 140px', fontSize: 12, fontWeight: 700 }}>Días del mes (vacío = 24)
            <input type="number" inputMode="numeric" min="1" max="31" step="1" value={diasMes} disabled={deshabilitado || guardando} onChange={(e) => setDiasMes(e.target.value)} style={ENTRADA} />
          </label>
          <label style={{ flex: '1 1 140px', fontSize: 12, fontWeight: 700 }}>Horas por día (vacío = 9)
            <input type="number" inputMode="decimal" min="1" max="24" step="0.5" value={horasDia} disabled={deshabilitado || guardando} onChange={(e) => setHorasDia(e.target.value)} style={ENTRADA} />
          </label>
        </div>
      )}
      {porHora && (
        <label style={{ fontSize: 12, fontWeight: 700 }}>Tarifa por hora (S/)
          <input type="number" inputMode="decimal" min="0.01" step="0.01" value={tarifa} disabled={deshabilitado || guardando} onChange={(e) => setTarifa(e.target.value)} style={ENTRADA} />
        </label>
      )}
      <label style={{ fontSize: 12, fontWeight: 700 }}>Horas extra desde (por período)
        <input type="number" inputMode="decimal" min="1" max="744" step="0.1" value={horasExtra} aria-label="Horas extra desde (por período)" aria-invalid={!!errorExtra} disabled={deshabilitado || guardando} onChange={(e) => setHorasExtra(e.target.value)} style={ENTRADA} />
        <small style={{ fontWeight: 400, color: 'var(--cp-soft)' }}>{modalidad === 'SEMANAL' ? 'horas por semana' : 'horas al mes'}. Vacío = las horas fuera del turno cuentan como extra y las aprueba el administrador. Con un número (por ejemplo 240 al mes, o 48 por semana) todas las horas trabajadas se pagan normal y solo lo que pase de ese número se paga con recargo.</small>
        {errorExtra && <small role="alert" style={{ display: 'block', color: 'var(--cp-rust)', fontWeight: 700 }}>{errorExtra}</small>}
      </label>
      <fieldset disabled={deshabilitado || guardando || sinUmbral} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        <legend style={{ fontSize: 12, fontWeight: 700, padding: 0 }}>Días de descanso pagados</legend>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
          {DIAS_DESCANSO.map(([d, nombre]) => (
            <label key={d} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, minHeight: 44, padding: '0 8px', fontSize: 13, fontWeight: 700 }}>
              <input type="checkbox" checked={descansos.includes(d)} onChange={(e) => setDescansos((a) => ordenar(e.target.checked ? [...a, d] : a.filter((x) => x !== d)))} />
              {nombre}
            </label>
          ))}
        </div>
        <small style={{ fontWeight: 400, color: 'var(--cp-soft)' }}>{sinUmbral ? 'Primero indica «Horas extra desde».' : 'Solo para personal en planilla (con «Horas extra desde»). Esos días se pagan aunque no se trabajen, con las horas de su turno.'}</small>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 8 }}>
          <label style={{ flex: '1 1 140px', fontSize: 12, fontWeight: 700 }}>Descanso fijo: días por período
            <input type="number" inputMode="numeric" min="0" max="31" step="1" value={fijoDias} aria-label="Descanso fijo: días por período" onChange={(e) => setFijoDias(e.target.value)} style={ENTRADA} />
          </label>
          <label style={{ flex: '1 1 140px', fontSize: 12, fontWeight: 700 }}>Horas por día de descanso
            <input type="number" inputMode="decimal" min="0" max="24" step="0.5" value={fijoHoras} aria-label="Horas por día de descanso" onChange={(e) => setFijoHoras(e.target.value)} style={ENTRADA} />
          </label>
        </div>
        <small style={{ fontWeight: 400, color: 'var(--cp-soft)' }}>Como el Excel: por ejemplo 4 días de 8 h al mes, sin importar cuántos domingos tenga. Si lo llenas, se usa este y no los días marcados arriba. Vacío = no se usa.</small>
      </fieldset>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
        <label style={{ flex: '1 1 140px', fontSize: 12, fontWeight: 700 }}>
          Se paga
          <select
            value={modalidad}
            disabled={deshabilitado || guardando}
            onChange={(e) => setModalidad(e.target.value as Modalidad)}
            style={{ minHeight: 44, width: '100%', borderRadius: 8, border: '1.5px solid var(--cp-line)', padding: '0 8px' }}
          >
            <option value="SEMANAL">Semanal (lunes a domingo)</option>
            <option value="MENSUAL">Mensual (mes calendario)</option>
          </select>
        </label>
        {!porHora && <label style={{ flex: '1 1 140px', fontSize: 12, fontWeight: 700 }}>
          Monto {modalidad === 'SEMANAL' ? 'semanal' : 'mensual'} (S/)
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="0.01"
            value={monto}
            disabled={deshabilitado || guardando}
            onChange={(e) => setMonto(e.target.value)}
            style={{ minHeight: 44, width: '100%', boxSizing: 'border-box', borderRadius: 8, border: '1.5px solid var(--cp-line)', padding: '0 8px' }}
          />
        </label>}
      </div>
      <div role="status" style={{ fontSize: 13 }}>
        {porHora ? 'Se paga por hora trabajada, sin sueldo mensual.' : eq ? <>Semanal: <strong>{soles(eq.semanal)}</strong> · Mensual: <strong>{soles(eq.mensual)}</strong>{vhRef ? <> · Valor hora: <strong>{soles(Math.round(vhRef * 100) / 100)}</strong></> : null}</> : 'Escribe el monto para ver el equivalente.'}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
        <label style={{ flex: '1 1 140px', fontSize: 12, fontWeight: 700 }}>Celular de pago (Yape / Plin)
          <input type="tel" inputMode="tel" maxLength={20} autoComplete="off" value={pagoCelular} disabled={deshabilitado || guardando} onChange={(e) => setPagoCelular(e.target.value)} style={ENTRADA} />
          {mostrarSugerencia && (
            <button
              type="button"
              aria-label="Usar el celular del usuario como celular de pago"
              disabled={deshabilitado || guardando}
              onClick={() => setPagoCelular(sugerido)}
              style={{ marginTop: 4, minHeight: 44, width: '100%', borderRadius: 8, border: '1.5px dashed var(--cp-line)', background: 'transparent', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
            >
              Usar el celular del usuario (···{sugerido.slice(-3)})
            </button>
          )}
        </label>
        <label style={{ flex: '1 1 140px', fontSize: 12, fontWeight: 700 }}>Medio de pago
          <select value={pagoMedio} disabled={deshabilitado || guardando} onChange={(e) => setPagoMedio(e.target.value)} style={ENTRADA}>
            <option value="">Sin indicar</option>
            {MEDIOS_PAGO.map((m) => <option key={m} value={m}>{m.charAt(0) + m.slice(1).toLowerCase()}</option>)}
          </select>
        </label>
      </div>
      <label style={{ fontSize: 12, fontWeight: 700 }}>Vigente desde (vacío = desde el inicio del período sin pagar)
        <input type="date" value={vigenteDesde} max={new Date().toISOString().slice(0, 10)} disabled={deshabilitado || guardando} onChange={(e) => setVigenteDesde(e.target.value)} style={ENTRADA} />
        <small style={{ fontWeight: 400, color: 'var(--cp-soft)' }}>Los días anteriores a esa fecha se siguen pagando con el sueldo de antes.</small>
      </label>
      {historial.length > 1 && (
        <div style={{ fontSize: 13 }}>
          <strong>Historial del sueldo</strong>
          <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
            {historial.map((h, i) => (
              <li key={`${h.vigenteDesde ?? 'siempre'}-${i}`}>
                {h.vigenteDesde ? `Vigente desde ${h.vigenteDesde.split('-').reverse().join('/')}` : 'Desde siempre (antes del historial)'}
                {': '}{h.metodo === 'TARIFA_HORA' ? `${soles(h.tarifaHora ?? 0)} por hora` : `${soles(h.modalidad === 'SEMANAL' ? h.semanal : h.mensual)} ${h.modalidad === 'SEMANAL' ? 'semanal' : 'mensual'}`}
                {i === 0 ? ' (actual)' : ''}
              </li>
            ))}
          </ul>
        </div>
      )}
      <small style={{ color: 'var(--cp-soft)' }}>Semanal = mensual × 12 ÷ 52. Mensual = semanal × 52 ÷ 12.</small>
      <div>
        <Boton type="button" variante="secundario" disabled={!valido || deshabilitado || guardando} onClick={() => void guardar()}>
          Guardar sueldo
        </Boton>
        {sucio && <small style={{ marginLeft: 8, color: 'var(--cp-rust)', fontWeight: 700 }}>Cambios sin guardar</small>}
      </div>
      {avisoPeriodoAnterior}
      {msg && <div role={msg.ok ? 'status' : 'alert'} style={{ fontWeight: 700, fontSize: 13, color: msg.ok ? 'var(--cp-green)' : 'var(--cp-rust)' }}>{msg.texto}</div>}
    </fieldset>
  );
}
