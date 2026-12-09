import { useCallback, useEffect, useState } from 'react';
import { Boton } from '../../comun/Boton';
import { Cargando } from '../../comun/Cargando';
import { EstadoVacio } from '../../comun/EstadoVacio';
import { Insignia } from '../../comun/Insignia';
import { Tarjeta } from '../../comun/Tarjeta';
import { DIAS_SEMANA, DiaBono, ESCALAS_SUGERIDAS, ETIQUETA_ESTADO_DIA, EscalaBono, EscalaEditable, InterruptorBono, ModoBono, cambiarBono, crearEscala, diasDelBono, editarEscala, estadoBono, forzarDiaBono, listarEscalas } from './bonoApi';
import { jornadaActual } from './jornada';
import { BanderasDia } from './BanderasBono';

type Avisar = (m: string | null) => void;
const mensajeDe = (e: unknown, fallback: string) => (e as any)?.mensaje ?? (e as any)?.message ?? fallback;
const soles = (n: number) => `S/ ${n.toLocaleString('es-PE', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
const haceDias = (iso: string, n: number) => new Date(new Date(`${iso}T12:00:00Z`).getTime() - n * 86_400_000).toISOString().slice(0, 10);
const aEditable = (e: EscalaBono): EscalaEditable => ({ ...e, niveles: e.niveles.map(({ nombre, ventaMinima, bono }) => ({ nombre, ventaMinima, bono })) });
const NUEVA: EscalaEditable = { nombre: '', diasSemana: [], fechas: [], activo: true, niveles: ESCALAS_SUGERIDAS[0].niveles.map((n) => ({ ...n })) };

/** Una escala: nombre, días de la semana, fechas especiales y 3 niveles (venta mínima y bono del día, todo editable). */
function FormEscala({ inicial, ocupado, alGuardar, alCancelar }: { inicial: EscalaEditable; ocupado: boolean; alGuardar: (e: EscalaEditable) => void; alCancelar?: () => void }) {
  const [e, setE] = useState<EscalaEditable>(inicial);
  const [fecha, setFecha] = useState('');
  const num = (v: string) => (v === '' ? 0 : Number(v));
  const cambiarNivel = (i: number, p: Partial<EscalaEditable['niveles'][number]>) => setE((x) => ({ ...x, niveles: x.niveles.map((n, k) => (k === i ? { ...n, ...p } : n)) }));
  const alternarDia = (d: number) => setE((x) => ({ ...x, diasSemana: x.diasSemana.includes(d) ? x.diasSemana.filter((v) => v !== d) : [...x.diasSemana, d].sort() }));
  const valido = e.nombre.trim().length >= 2 && (e.diasSemana.length > 0 || e.fechas.length > 0) && e.niveles.every((n) => n.nombre.trim() && n.ventaMinima > 0 && n.bono >= 0) && e.niveles.every((n, i) => i === 0 || n.ventaMinima > e.niveles[i - 1].ventaMinima);
  return (
    <form className="as-vista" aria-label={`Escala ${e.nombre || 'nueva'}`} onSubmit={(ev) => { ev.preventDefault(); if (valido) alGuardar(e); }}>
      <label className="as-campo">Nombre<input value={e.nombre} maxLength={60} onChange={(ev) => setE({ ...e, nombre: ev.target.value })} /></label>
      <fieldset className="as-campo" style={{ border: 0, padding: 0 }}>
        <legend>Días de la semana</legend>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {DIAS_SEMANA.map((n, d) => (
            <label key={d} style={{ display: 'flex', alignItems: 'center', gap: 4, fontWeight: 600 }}>
              <input type="checkbox" checked={e.diasSemana.includes(d)} onChange={() => alternarDia(d)} />{n}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="as-campo">
        Fechas especiales (mandan sobre el día de la semana)
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          {e.fechas.map((f) => (
            <button key={f} type="button" className="as-enlace" aria-label={`Quitar ${f}`} onClick={() => setE({ ...e, fechas: e.fechas.filter((x) => x !== f) })}>{f} ✕</button>
          ))}
          <input type="date" aria-label="Nueva fecha especial" value={fecha} onChange={(ev) => setFecha(ev.target.value)} />
          <Boton type="button" variante="secundario" tamano="pequeno" disabled={!fecha || e.fechas.includes(fecha)} onClick={() => { setE({ ...e, fechas: [...e.fechas, fecha].sort() }); setFecha(''); }}>Agregar fecha</Boton>
        </div>
      </div>
      <div className="as-tabla-wrap">
        <table className="as-tabla">
          <thead><tr><th>Nivel</th><th>Venta del día desde (S/)</th><th>Bono total del día (S/)</th></tr></thead>
          <tbody>
            {e.niveles.map((n, i) => (
              <tr key={i}>
                <td data-label="Nivel"><input aria-label={`Nombre del nivel ${i + 1}`} value={n.nombre} maxLength={40} onChange={(ev) => cambiarNivel(i, { nombre: ev.target.value })} /></td>
                <td data-label="Venta desde"><input aria-label={`Venta mínima de ${n.nombre}`} type="number" min={1} step="any" value={n.ventaMinima || ''} onChange={(ev) => cambiarNivel(i, { ventaMinima: num(ev.target.value) })} /></td>
                <td data-label="Bono"><input aria-label={`Bono de ${n.nombre}`} type="number" min={0} step="any" value={n.bono} onChange={(ev) => cambiarNivel(i, { bono: num(ev.target.value) })} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontWeight: 600 }}>
        <input type="checkbox" checked={e.activo} onChange={(ev) => setE({ ...e, activo: ev.target.checked })} /> Escala activa
      </label>
      {!valido && <small className="as-ayuda">Falta: nombre, al menos un día o fecha, y cada nivel con más venta que el anterior.</small>}
      <div style={{ display: 'flex', gap: 8 }}>
        <Boton type="submit" disabled={ocupado || !valido}>Guardar escala</Boton>
        {alCancelar && <Boton type="button" variante="secundario" onClick={alCancelar}>Cancelar</Boton>}
      </div>
    </form>
  );
}

/** Nombres de los niveles de una escala, de menor a mayor. */
const nivelesDe = (escalas: EscalaBono[], nombre: string | null): string[] =>
  [...(escalas.find((e) => e.nombre === nombre)?.niveles ?? [])].sort((a, b) => a.ventaMinima - b.ventaMinima).map((n) => n.nombre);

/** Resumen del período: cuántos días llegó a cada nivel y el bono que se habría repartido (simulado) o se reparte. */
function ResumenSeguimiento({ dias, escalas }: { dias: DiaBono[]; escalas: EscalaBono[] }) {
  const nombres = Array.from(new Set(escalas.flatMap((e) => nivelesDe([e], e.nombre))));
  const cuenta = (n: string | null) => dias.filter((d) => d.nivel === n).length;
  const total = dias.reduce((a, d) => a + d.bono, 0);
  const mejor = dias.reduce<DiaBono | null>((m, d) => (m === null || d.venta > m.venta ? d : m), null);
  return (
    <section aria-label="Resumen del seguimiento" data-testid="resumen-bono" style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
      {[...nombres].reverse().map((n) => (
        <div key={n} style={{ border: '1.5px solid var(--cp-line)', borderRadius: 12, padding: '8px 12px', minWidth: 110 }}>
          <div style={{ fontSize: 22 }} aria-hidden="true">🚩</div>
          <strong>{cuenta(n)} {cuenta(n) === 1 ? 'día' : 'días'}</strong>
          <div style={{ fontSize: 12, color: 'var(--cp-soft)' }}>llegó a {n}</div>
        </div>
      ))}
      <div style={{ border: '1.5px solid var(--cp-line)', borderRadius: 12, padding: '8px 12px', minWidth: 110 }}>
        <div style={{ fontSize: 22 }} aria-hidden="true">⚑</div>
        <strong>{cuenta(null)} {cuenta(null) === 1 ? 'día' : 'días'}</strong>
        <div style={{ fontSize: 12, color: 'var(--cp-soft)' }}>sin bono</div>
      </div>
      <div style={{ border: '1.5px solid var(--cp-gold)', background: 'var(--cp-cream)', borderRadius: 12, padding: '8px 12px', minWidth: 140 }}>
        <div style={{ fontSize: 22 }} aria-hidden="true">💰</div>
        <strong data-testid="bono-acumulado">{soles(total)}</strong>
        <div style={{ fontSize: 12, color: 'var(--cp-soft)' }}>bono del período{mejor ? ` · mejor día ${mejor.fecha} (${soles(mejor.venta)})` : ''}</div>
      </div>
    </section>
  );
}

/** Bono por rendimiento diario: escalas editables y estado de cada día (el ADMIN confirma los días sin cierre de caja). */
export function BonoRendimientoTab({ onError, onOk }: { onError: Avisar; onOk: Avisar }) {
  const [escalas, setEscalas] = useState<EscalaBono[] | null>(null);
  const [interruptor, setInterruptor] = useState<InterruptorBono | null>(null);
  const [dias, setDias] = useState<DiaBono[] | null>(null);
  // Cuántos días hacia atrás se ve el seguimiento
  const [rangoDias, setRangoDias] = useState<14 | 30>(14);
  const [editando, setEditando] = useState<number | 'nueva' | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [forzando, setForzando] = useState<string | null>(null);
  const [motivo, setMotivo] = useState('');

  const cargar = useCallback(() => {
    const hoy = jornadaActual();
    estadoBono().then(setInterruptor).catch((e) => onError(mensajeDe(e, 'No pudimos leer si el bono está prendido.')));
    listarEscalas().then(setEscalas).catch((e) => onError(mensajeDe(e, 'No pudimos cargar las escalas.')));
    diasDelBono(haceDias(hoy, rangoDias - 1), hoy).then(setDias).catch((e) => onError(mensajeDe(e, 'No pudimos cargar los días.')));
  }, [onError, rangoDias]);
  useEffect(cargar, [cargar]);

  const ejecutar = async (f: () => Promise<unknown>, ok: string) => {
    setOcupado(true);
    onError(null);
    try {
      await f();
      onOk(ok);
      setEditando(null);
      setForzando(null);
      setMotivo('');
      cargar();
    } catch (e) {
      onError(mensajeDe(e, 'No se pudo guardar.'));
    } finally {
      setOcupado(false);
    }
  };

  if (!escalas || !interruptor) return <Cargando mensaje="Cargando" />;
  const modo = interruptor.modo;
  const desdeTxt = (interruptor.desde ?? '').split('-').reverse().join('/');
  const cambiar = (m: ModoBono, ok: string) => void ejecutar(async () => { await cambiarBono(m); }, ok);
  const TEXTO: Record<ModoBono, string> = {
    APAGADO: 'Apagado: no se muestra la meta, no se calcula ningún día y no se suma nada a la planilla. Al prenderlo o simularlo, solo cuentan los días desde hoy.',
    SIMULADO: `Simulado desde el ${desdeTxt}: aquí ves la venta de cada día, el nivel y el bono que se habría repartido. NO se paga, NO se suma a la planilla y el personal NO ve la meta.`,
    PRENDIDO: `Cuenta desde el ${desdeTxt}. La meta se ve en Escritorio y Mi asistencia, y el bono se suma a la planilla.`,
  };
  return (
    <div className="as-vista">
      <section aria-label="Interruptor del bono" style={{ border: `1.5px solid ${modo === 'PRENDIDO' ? 'var(--cp-green)' : modo === 'SIMULADO' ? 'var(--cp-orange)' : 'var(--cp-line)'}`, borderRadius: 12, padding: 12, display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ flex: '1 1 260px' }}>
          <strong>Bono por rendimiento: {modo}</strong>
          <p className="as-ayuda" style={{ margin: '4px 0 0' }}>{TEXTO[modo]}</p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {modo !== 'PRENDIDO' && <Boton type="button" disabled={ocupado} onClick={() => cambiar('PRENDIDO', 'Bono prendido. Cuenta desde hoy.')}>Prender bono</Boton>}
          {modo !== 'SIMULADO' && <Boton type="button" variante="secundario" disabled={ocupado} onClick={() => cambiar('SIMULADO', 'Bono en simulación: no se paga ni se muestra al personal.')}>Prender simulado</Boton>}
          {modo !== 'APAGADO' && <Boton type="button" variante="secundario" disabled={ocupado} onClick={() => cambiar('APAGADO', 'Bono apagado.')}>Apagar bono</Boton>}
        </div>
      </section>
      <p className="as-ayuda">
        Si la venta del día (con envío, sin propina) llega a un nivel, el bono total de ese nivel se reparte entre todos los que marcaron asistencia ese día, según sus horas, y se suma a la planilla.
        El resultado de un día es definitivo al cerrar su caja. Todos los montos son editables y no cambian días ya fijados.
      </p>
      <h3>Escalas</h3>
      {escalas.length === 0 && editando !== 'nueva' && (
        <EstadoVacio
          titulo="Aún no hay escalas"
          descripcion="Puedes cargar una propuesta (lunes a viernes, sábado y domingo con Gold, Platinum y Diamond) y ajustar los montos."
          accion={<Boton type="button" disabled={ocupado} onClick={() => void ejecutar(async () => { for (const e of ESCALAS_SUGERIDAS) await crearEscala(e); }, 'Escalas sugeridas cargadas. Ajusta los montos.')}>Cargar escalas sugeridas</Boton>}
        />
      )}
      {escalas.map((e) => (
        <Tarjeta key={e.id}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <strong>{e.nombre}</strong>
            <span>
              {e.diasSemana.map((d) => DIAS_SEMANA[d]).join(', ')}{e.fechas.length ? ` · fechas: ${e.fechas.join(', ')}` : ''}{' '}
              <Insignia variante={e.activo ? 'exito' : 'neutro'}>{e.activo ? 'Activa' : 'Apagada'}</Insignia>
            </span>
          </div>
          {editando === e.id ? (
            <FormEscala inicial={aEditable(e)} ocupado={ocupado} alCancelar={() => setEditando(null)} alGuardar={(x) => void ejecutar(() => editarEscala(e.id, x), 'Escala guardada.')} />
          ) : (
            <>
              <p style={{ margin: '6px 0' }}>{e.niveles.map((n) => `${n.nombre}: desde ${soles(n.ventaMinima)} → bono ${soles(n.bono)}`).join(' · ')}</p>
              <Boton type="button" variante="secundario" tamano="pequeno" onClick={() => setEditando(e.id)}>Editar</Boton>
            </>
          )}
        </Tarjeta>
      ))}
      {editando === 'nueva' ? (
        <Tarjeta><FormEscala inicial={NUEVA} ocupado={ocupado} alCancelar={() => setEditando(null)} alGuardar={(x) => void ejecutar(() => crearEscala(x), 'Escala creada.')} /></Tarjeta>
      ) : (
        <div><Boton type="button" variante="secundario" onClick={() => setEditando('nueva')}>Nueva escala</Boton></div>
      )}

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <h3 style={{ margin: 0 }}>Seguimiento: últimos {rangoDias} días</h3>
        <div role="group" aria-label="Rango del seguimiento" style={{ display: 'flex', gap: 6 }}>
          {([14, 30] as const).map((n) => (
            <Boton key={n} type="button" tamano="pequeno" variante={rangoDias === n ? 'primario' : 'secundario'} aria-pressed={rangoDias === n} onClick={() => setRangoDias(n)}>{n} días</Boton>
          ))}
        </div>
      </div>
      {dias && dias.length > 0 && <ResumenSeguimiento dias={dias} escalas={escalas ?? []} />}
      {!dias ? <Cargando mensaje="Cargando" /> : dias.length === 0 ? <EstadoVacio titulo="Sin días con escala" descripcion="Aparecerán desde el día en que se crea la primera escala." /> : (
        <div className="as-tabla-wrap">
          <table className="as-tabla">
            <thead><tr><th>Día</th><th>Escala</th><th>Venta</th><th>Banderas</th><th>Nivel</th><th>Bono del día</th><th>Estado</th><th>Acciones</th></tr></thead>
            <tbody>
              {dias.map((d) => (
                <tr key={d.fecha}>
                  <td data-label="Día" className="as-num">{d.fecha}</td>
                  <td data-label="Escala">{d.escala ?? '—'}</td>
                  <td data-label="Venta" className="as-num">{soles(d.venta)}</td>
                  <td data-label="Banderas"><BanderasDia niveles={nivelesDe(escalas ?? [], d.escala)} nivel={d.nivel} /></td>
                  <td data-label="Nivel">{d.nivel ?? 'Sin nivel'}</td>
                  <td data-label="Bono" className="as-num">{soles(d.bono)}</td>
                  <td data-label="Estado"><Insignia variante={d.estado === 'DEFINITIVO' ? 'exito' : d.estado === 'FORZADO' ? 'acento' : d.estado === 'PENDIENTE_CIERRE' ? 'aviso' : 'neutro'}>{ETIQUETA_ESTADO_DIA[d.estado]}</Insignia></td>
                  <td data-label="Acciones">
                    {d.estado === 'PENDIENTE_CIERRE' && forzando !== d.fecha && (
                      <Boton type="button" variante="secundario" tamano="pequeno" onClick={() => { setForzando(d.fecha); setMotivo(''); }}>Confirmar sin cierre</Boton>
                    )}
                    {forzando === d.fecha && (
                      <form style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }} onSubmit={(ev) => { ev.preventDefault(); void ejecutar(() => forzarDiaBono(d.fecha, motivo), 'Día confirmado.'); }}>
                        <input aria-label={`Motivo para confirmar ${d.fecha}`} placeholder="Motivo (mín. 10 letras)" value={motivo} onChange={(ev) => setMotivo(ev.target.value)} maxLength={300} />
                        <Boton type="submit" tamano="pequeno" disabled={ocupado || motivo.trim().length < 10}>Confirmar</Boton>
                        <Boton type="button" variante="secundario" tamano="pequeno" onClick={() => setForzando(null)}>Cancelar</Boton>
                      </form>
                    )}
                    {d.motivo && <small className="as-ayuda">{d.motivo}</small>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
