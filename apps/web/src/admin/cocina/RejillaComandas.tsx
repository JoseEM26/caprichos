import { Children, type CSSProperties, type ReactNode } from 'react';

/**
 * Empaquetado tipo "masonry" con columnas CSS: cada comanda mide solo lo que su
 * contenido pide (sin alto fijo ni filas iguales) y las columnas se llenan sin huecos.
 * Orden FIFO: las columnas se llenan de arriba a abajo y de izquierda a derecha, así que
 * la comanda más antigua (primera del arreglo) queda arriba a la izquierda.
 *
 * Con la clase `vt-fija` (control «Por fila» de useVistaTarjetas) pasa a grid para que
 * esa clase fuerce el número de columnas; sin ella queda el masonry de siempre.
 */
export function RejillaComandas({
  children,
  anchoColumna = 262,
  className,
  style,
}: {
  children: ReactNode;
  anchoColumna?: number;
  className?: string;
  style?: CSSProperties;
}) {
  const fija = className?.split(' ').includes('vt-fija') ?? false;
  return (
    <div
      data-testid="rejilla-comandas"
      className={className || undefined}
      style={{
        ...(fija
          ? { display: 'grid', alignItems: 'start', rowGap: '10px', columnGap: '10px' }
          : { columnWidth: `${anchoColumna}px`, columnGap: '10px' }),
        width: '100%',
        boxSizing: 'border-box',
        ...style,
      }}
    >
      {Children.map(children, (hijo) => (
        <div style={fija ? { display: 'block', minWidth: 0 } : { breakInside: 'avoid', marginBottom: '10px', display: 'block' }}>{hijo}</div>
      ))}
    </div>
  );
}
