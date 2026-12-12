import { useEffect, useRef, useState } from 'react';

export interface CarruselProductoProps {
  /** Fotos en orden (la principal primero). Con una sola no se dibujan controles. */
  fotos: string[];
  nombre: string;
  /** Si cambia, el carrusel salta a esa foto (p. ej. la del sabor o tamaño elegido). */
  foco?: string | null;
  /** Contador de toques: permite volver a saltar a la misma foto tras deslizar. */
  focoN?: number;
  alto?: number;
  /** Tocar la foto la amplía (lo resuelve quien lo usa). */
  alAmpliar?: (url: string) => void;
}

const flecha = (lado: 'left' | 'right'): React.CSSProperties => ({
  position: 'absolute', top: '50%', [lado]: 8, transform: 'translateY(-50%)', width: 44, height: 44, borderRadius: 22,
  border: '1.5px solid var(--cp-navy)', background: 'var(--cp-white)', color: 'var(--cp-navy)', fontSize: 22, fontWeight: 800, zIndex: 2, cursor: 'pointer',
});

/**
 * Carrusel grande de las fotos de un producto: flechas, puntos, teclado ← → y deslizar con el dedo.
 * Sin scroll horizontal de la página (el contenido va recortado dentro de su caja).
 */
export function CarruselProducto({ fotos, nombre, foco, focoN, alto = 240, alAmpliar }: CarruselProductoProps) {
  const [idx, setIdx] = useState(0);
  const inicioX = useRef<number | null>(null);
  const n = fotos.length;
  const actual = Math.min(idx, n - 1);

  useEffect(() => {
    if (!foco) return;
    const i = fotos.indexOf(foco);
    if (i >= 0) setIdx(i);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [foco, focoN]);

  const ir = (i: number) => setIdx(((i % n) + n) % n);

  if (n <= 1) return null;

  return (
    <div
      role="region"
      aria-roledescription="carrusel"
      aria-label={`Fotos de ${nombre}`}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') { e.preventDefault(); ir(actual - 1); }
        if (e.key === 'ArrowRight') { e.preventDefault(); ir(actual + 1); }
      }}
      onTouchStart={(e) => { inicioX.current = e.touches[0].clientX; }}
      onTouchEnd={(e) => {
        if (inicioX.current === null) return;
        const dx = e.changedTouches[0].clientX - inicioX.current;
        inicioX.current = null;
        if (Math.abs(dx) > 40) ir(actual + (dx < 0 ? 1 : -1));
      }}
      style={{ position: 'relative', width: '100%', height: alto, overflow: 'hidden', background: 'var(--cp-sand)', touchAction: 'pan-y' }}
    >
      <div style={{ display: 'flex', height: '100%', transform: `translateX(-${actual * 100}%)`, transition: 'transform .25s ease' }}>
        {fotos.map((url, i) => (
          <div key={url} role="group" aria-roledescription="diapositiva" aria-label={`${i + 1} de ${n}`} aria-hidden={i !== actual} style={{ flex: '0 0 100%', minWidth: 0, position: 'relative', overflow: 'hidden' }}>
            <img src={url} alt="" aria-hidden="true" loading="lazy" style={{ position: 'absolute', left: '-10%', top: '-10%', width: '120%', height: '120%', objectFit: 'cover', filter: 'blur(22px)', opacity: 0.55 }} />
            <button
              type="button"
              onClick={() => alAmpliar?.(url)}
              tabIndex={i === actual ? 0 : -1}
              aria-label={`Ampliar la foto ${i + 1} de ${n} de ${nombre}`}
              style={{ position: 'relative', width: '100%', height: '100%', border: 0, padding: 0, background: 'transparent', cursor: alAmpliar ? 'zoom-in' : 'default', display: 'block' }}
            >
              <img src={url} alt={`${nombre}, foto ${i + 1} de ${n}`} loading={i === 0 ? 'eager' : 'lazy'} draggable={false} style={{ height: '100%', maxWidth: '100%', objectFit: 'contain', display: 'block', margin: '0 auto' }} />
            </button>
          </div>
        ))}
      </div>
      <button type="button" aria-label="Anterior" onClick={() => ir(actual - 1)} style={flecha('left')}>‹</button>
      <button type="button" aria-label="Siguiente" onClick={() => ir(actual + 1)} style={flecha('right')}>›</button>
      <div role="group" aria-label="Elegir foto" style={{ position: 'absolute', left: 0, right: 0, bottom: 4, display: 'flex', justifyContent: 'center', flexWrap: 'wrap', zIndex: 2 }}>
        {fotos.map((url, i) => (
          <button
            key={url}
            type="button"
            aria-label={`Ir a la foto ${i + 1}`}
            aria-current={i === actual ? 'true' : undefined}
            onClick={() => ir(i)}
            style={{ width: 28, height: 28, minWidth: 28, border: 0, background: 'transparent', padding: 0, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 5, background: i === actual ? 'var(--cp-navy)' : 'var(--cp-white)', border: '1.5px solid var(--cp-navy)' }} />
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Fotos del carrusel: la principal, las extras y luego las demás (tamaños, sabores, opciones).
 * Sin repetidas. Devuelve solo la principal (o nada) cuando no hay extras, para que la carta quede como siempre.
 */
export function fotosDelCarrusel(principal: string | null | undefined, extras: Array<{ url: string | null }> | undefined, ...mas: (string | null | undefined)[]): string[] {
  const out: string[] = [];
  for (const u of [principal, ...(extras ?? []).map((e) => e.url), ...mas]) if (u && !out.includes(u)) out.push(u);
  return out;
}
