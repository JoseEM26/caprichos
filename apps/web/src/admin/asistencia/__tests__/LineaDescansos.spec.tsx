import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { fechasCortas, LineaDescansos } from '../LineaDescansos';
import { PestanaAsistencia } from '../PlanillaPersonaAsistencia';

const DOM = ['2026-11-08', '2026-11-15', '2026-11-22', '2026-11-29'];

describe('LineaDescansos', () => {
  it('lista corta de fechas', () => {
    expect(fechasCortas(DOM)).toBe('8, 15, 22 y 29 nov');
    expect(fechasCortas(['2026-10-25', '2026-11-01'])).toBe('25 oct · 1 nov');
  });
  it('con descansos pinta la línea y las fechas', () => {
    render(<LineaDescansos dias={DOM} min={2100} monto={291.55} />);
    expect(screen.getByText(/Descansos pagados: 4 días \(35\.00 h\) → S\/\s?291\.55/)).toBeInTheDocument();
    expect(screen.getByText(/8, 15, 22 y 29 nov/)).toBeInTheDocument();
  });
  it('descanso fijo: «4 días de 8 h» y la nota de que es fijo', () => {
    render(<LineaDescansos dias={[]} min={1920} monto={266.67} fijo={{ dias: 4, horas: 8 }} />);
    expect(screen.getByText(/Descansos pagados: 4 días de 8 h \(32\.00 h\) → S\/\s?266\.67/)).toBeInTheDocument();
    expect(screen.getByText(/Descanso fijo del período/)).toBeInTheDocument();
  });
  it('sin descansos (ausente o vacío) no pinta nada', () => {
    const { container, rerender } = render(<LineaDescansos />);
    expect(container).toBeEmptyDOMElement();
    rerender(<LineaDescansos dias={[]} min={0} monto={0} />);
    expect(container).toBeEmptyDOMElement();
  });
  it('en la planilla por persona aparece solo si hay descansos', () => {
    const c = (r: any): any => ({ d: { partyId: 1, dias: [] }, r: { ganado: 0, extraMin: 0, extraAprobadaMin: 0, pagoExtra: 0, ...r }, pagado: false, ocupado: false, faltan: 0, penal: 0, detallePenal: [], ejecutar: () => undefined });
    const { unmount } = render(<PestanaAsistencia c={c({ descansosPagadosDias: DOM, descansosPagadosMin: 2100, pagoDescansos: 291.55 })} />);
    expect(screen.getByText(/Descansos pagados: 4 días/)).toBeInTheDocument();
    unmount();
    render(<PestanaAsistencia c={c({})} />);
    expect(screen.queryByText(/Descansos pagados/)).toBeNull();
  });
});
