import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DesgloseUmbral } from '../DesgloseUmbral';

describe('DesgloseUmbral', () => {
  it('con umbral muestra el desglose y el recargo si lo hay', () => {
    render(<DesgloseUmbral d={{ umbralExtraHoras: 240, horasPeriodoMin: 8244, extraSobreUmbralMin: 0, recargoExtra: 0 }} />);
    expect(screen.getByText('Horas del período: 137.40 h · Horas extra desde: 240 h · Sobre el umbral: 0.00 h')).toBeInTheDocument();
    expect(screen.queryByText(/Recargo por horas extra/)).toBeNull();
  });
  it('con recargo agrega la línea', () => {
    render(<DesgloseUmbral d={{ umbralExtraHoras: 240, horasPeriodoMin: 15000, extraSobreUmbralMin: 600, recargoExtra: 12.5 }} />);
    expect(screen.getByText(/Sobre el umbral: 10.00 h/)).toBeInTheDocument();
    expect(screen.getByText(/Recargo por horas extra: S\/\s?12\.50/)).toBeInTheDocument();
  });
  it('sin umbral (ausente o null) no pinta nada', () => {
    const { container, rerender } = render(<DesgloseUmbral d={{}} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<DesgloseUmbral d={{ umbralExtraHoras: null }} />);
    expect(container).toBeEmptyDOMElement();
  });
});
