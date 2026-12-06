import { soles } from './planillaApi';

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** «8, 15, 22 y 29 nov» (agrupa por mes; varios meses se separan con « · »). */
export function fechasCortas(dias: string[]): string {
  const porMes = new Map<string, number[]>();
  for (const f of [...dias].sort()) {
    const [, m, d] = f.split('-');
    const k = MESES[Number(m) - 1] ?? m;
    porMes.set(k, [...(porMes.get(k) ?? []), Number(d)]);
  }
  return [...porMes].map(([mes, ds]) => `${ds.length > 1 ? `${ds.slice(0, -1).join(', ')} y ${ds[ds.length - 1]}` : ds[0]} ${mes}`).join(' · ');
}

/** «Descansos pagados: 5 días (35.00 h) → S/ 291.55»; sin descansos no pinta nada. */
export function LineaDescansos({ dias, min, monto, fijo }: { dias?: string[]; min?: number; monto?: number; fijo?: { dias: number; horas: number } | null }) {
  if (fijo) {
    return (
      <div data-testid="linea-descansos">
        <p style={{ margin: '4px 0' }}>Descansos pagados: {fijo.dias} {fijo.dias === 1 ? 'día' : 'días'} de {fijo.horas} h ({((min ?? 0) / 60).toFixed(2)} h) → {soles(monto ?? 0)}</p>
        <p className="as-ayuda">Descanso fijo del período. Se paga aunque no se haya trabajado.</p>
      </div>
    );
  }
  if (!dias || dias.length === 0) return null;
  return (
    <div data-testid="linea-descansos">
      <p style={{ margin: '4px 0' }}>Descansos pagados: {dias.length} {dias.length === 1 ? 'día' : 'días'} ({((min ?? 0) / 60).toFixed(2)} h) → {soles(monto ?? 0)}</p>
      <p className="as-ayuda">{fechasCortas(dias)}. Se pagan aunque no se haya trabajado.</p>
    </div>
  );
}
