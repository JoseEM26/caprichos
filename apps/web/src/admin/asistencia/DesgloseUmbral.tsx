import { soles } from './planillaApi';

export interface DatosUmbral { umbralExtraHoras?: number | null; horasPeriodoMin?: number; extraSobreUmbralMin?: number; recargoExtra?: number }

const h2 = (min?: number) => ((min ?? 0) / 60).toFixed(2);

/** Desglose de horas extra en modo «planilla» (horas extra desde X h por período). Sin umbral no muestra nada. */
export function DesgloseUmbral({ d }: { d: DatosUmbral | null | undefined }) {
  if (!d || d.umbralExtraHoras == null) return null;
  return (
    <div data-testid="desglose-umbral">
      <p className="as-ayuda">Horas del período: {h2(d.horasPeriodoMin)} h · Horas extra desde: {d.umbralExtraHoras} h · Sobre el umbral: {h2(d.extraSobreUmbralMin)} h</p>
      {(d.recargoExtra ?? 0) > 0 && <p className="as-ayuda">Recargo por horas extra: {soles(d.recargoExtra as number)}</p>}
    </div>
  );
}
