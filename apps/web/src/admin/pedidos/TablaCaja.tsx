import '../../comun/tabla/tabla-comun.css';
import { totalDe } from './resumenDia';
import { memo, useMemo } from 'react';
import type { Pedido } from './pedidosApi';
import { COLUMNAS_CAJA } from './columnasCaja';
import { estadoVisual } from './estadosCaja';
import { mediosDePedido, medioPorCulqi, montosPorMedio, mediosVistos, parteEnMedios, MEDIOS_FILTRO } from './mediosFila';
import { MotivoAnulacion } from './MotivoAnulacion';
import { EtiquetaMedio } from './EtiquetaMedio';
import { IconoMedioPago } from '../../comun/IconoMedioPago';
import { paraCuandoDe } from './programado';

const soles = (n: number) => `S/ ${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const anulado = (p: Pedido) => ['ANULADO', 'RECHAZADO'].includes(String(p.estado).toUpperCase());

export interface TotalesTabla {
  filas: number;
  total: number;
  propina: number;
  porMedio: Record<string, number>;
}

/**
 * Totales del filtro (los anulados y rechazados no suman). Por medio: los montos del cobro (o del plan).
 * Con filtro de medio, un pago dividido suma solo su parte en esos medios: el pie es la suma de lo que muestran las filas.
 */
export function totalesDeFilas(filas: Pedido[], mediosFiltro: readonly string[] = []): TotalesTabla {
  const t: TotalesTabla = { filas: filas.length, total: 0, propina: 0, porMedio: {} };
  const cent = (v: number) => Math.round(v * 100);
  let total = 0;
  let propina = 0;
  const porMedio: Record<string, number> = {};
  for (const p of filas) {
    if (anulado(p)) continue;
    total += cent(parteEnMedios(p, mediosFiltro) ?? totalDe(p));
    propina += cent(Number(p.propina || 0));
    const vistos = mediosFiltro.length ? mediosVistos(p, mediosFiltro) : null;
    // Lo pagado por Culqi se totaliza aparte (YAPE_CULQI…): no es lo que llegó al Yape ni al POS del local
    for (const [m, v] of Object.entries(montosPorMedio(p))) {
      if (vistos && !vistos.has(m)) continue;
      const clave = medioPorCulqi(p, m) ? `${m}_CULQI` : m;
      porMedio[clave] = (porMedio[clave] ?? 0) + cent(v);
    }
  }
  t.total = total / 100;
  t.propina = propina / 100;
  for (const [m, v] of Object.entries(porMedio)) t.porMedio[m] = v / 100;
  return t;
}

const SIN_FILTRO: readonly string[] = [];

const TOTALES_CULQI = [
  { id: 'YAPE_CULQI', n: 'Yape · Culqi', icono: 'YAPE' },
  { id: 'TARJETA_CULQI', n: 'Tarjeta · Culqi', icono: 'TARJETA' },
];

export interface TablaCajaProps {
  /** Filas de la página actual. */
  filas: Pedido[];
  /** Todas las filas del filtro (para los totales al pie). */
  todas: Pedido[];
  columnas: string[];
  /** Medios del filtro «Medio de pago»: con ellos, cada fila y el pie muestran solo la parte de esos medios */
  mediosFiltro?: readonly string[];
  seleccionadoId?: string | null;
  alVerDetalle: (p: Pedido) => void;
}

const Fila = memo(function Fila({ p, columnas, mediosFiltro, alVerDetalle }: { p: Pedido; columnas: string[]; mediosFiltro: readonly string[]; alVerDetalle: (p: Pedido) => void }) {
  const v = estadoVisual(p);
  return (
    <tr data-estado={v.clave} data-testid="fila-caja">
      {columnas.map((id) => {
        const c = COLUMNAS_CAJA.find((x) => x.id === id)!;
        let contenido: React.ReactNode = c.texto(p, mediosFiltro);
        if (id === 'estado') {
          // Programado: dice para cuándo (texto, no solo color)
          const pc = paraCuandoDe(p);
          contenido = (
            <>
              <span className="cj2-tb-chip" style={{ background: v.bg, color: v.fg }}>{v.l}</span>
              <MotivoAnulacion pedido={p} />
              {pc?.programado && <span data-testid="tabla-programado" style={{ display: 'block', fontSize: 12, fontWeight: 700 }}>📅 {pc.cuando}</span>}
            </>
          );
        }
        if (id === 'medios') {
          const m = mediosDePedido(p);
          contenido = m.length ? m.map((x) => (
            <span key={x} className="cj2-tb-chip cj2-tb-medio" data-medio={x} data-origen={medioPorCulqi(p, x) ? 'CULQI' : undefined} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <EtiquetaMedio medio={x} culqi={medioPorCulqi(p, x)} />
            </span>
          )) : '';
        }
        return (
          <td key={id} className={c.numerica ? 'cj2-tb-num' : undefined} data-col={id} title={typeof contenido === 'string' ? contenido : undefined} style={id === 'numero' ? { fontWeight: 900, fontSize: 16 } : undefined}>
            {contenido}
          </td>
        );
      })}
      <td className="cj2-tb-ver">
        <button type="button" className="cj2-btn cj2-tb-btn" aria-label={`Ver detalle (${p.codigo})`} onClick={() => alVerDetalle(p)}>
          Ver detalle
        </button>
      </td>
    </tr>
  );
});

/** Tabla compacta para cuadrar la caja: cabecera fija, scroll horizontal dentro de su cuadro y totales al pie. */
export function TablaCaja({ filas, todas, columnas, mediosFiltro = SIN_FILTRO, alVerDetalle }: TablaCajaProps) {
  const totales = useMemo(() => totalesDeFilas(todas, mediosFiltro), [todas, mediosFiltro]);
  const medios = [
    ...MEDIOS_FILTRO.filter((m) => totales.porMedio[m.id] != null).map((m) => ({ ...m, icono: m.id })),
    ...TOTALES_CULQI.filter((m) => totales.porMedio[m.id] != null),
  ];
  return (
    <div className="cj2-tabla-marco" data-testid="tabla-caja">
      <div className="cj2-tabla-scroll">
        <table className="cj2-tabla">
          <thead>
            <tr>
              {columnas.map((id) => {
                const c = COLUMNAS_CAJA.find((x) => x.id === id)!;
                return <th key={id} scope="col" className={c.numerica ? 'cj2-tb-num' : undefined}>{c.titulo}</th>;
              })}
              <th scope="col" aria-label="Acciones" />
            </tr>
          </thead>
          <tbody>
            {filas.map((p) => (
              <Fila key={p.id} p={p} columnas={columnas} mediosFiltro={mediosFiltro} alVerDetalle={alVerDetalle} />
            ))}
          </tbody>
        </table>
      </div>
      <div className="cj2-tabla-pie" data-testid="totales-tabla">
        <span><strong>{totales.filas}</strong> {totales.filas === 1 ? 'pedido' : 'pedidos'}</span>
        <span data-testid="total-filtro">Total <strong>{soles(totales.total)}</strong></span>
        {totales.propina > 0 && <span>Propinas <strong>{soles(totales.propina)}</strong></span>}
        {medios.map((m) => (
          <span key={m.id} data-testid={`total-medio-${m.id}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <IconoMedioPago medio={m.icono} tamano={15} ariaHidden />
            <span>{m.n}</span> <strong>{soles(totales.porMedio[m.id])}</strong>
          </span>
        ))}
        <span className="cj2-tabla-nota">Sin anulados ni rechazados</span>
      </div>
    </div>
  );
}
