import { useState } from 'react';
import { IndicadorSubida } from '../../comun/IndicadorSubida';
import { useSubidaArchivo } from '../../comun/useSubidaArchivo';
import { catalogoApi, type ImagenProductoAdmin } from './catalogoApi';

export const MAX_IMAGENES_EXTRA = 10;

/**
 * «Más imágenes» del producto: la principal va primero (se cambia arriba, en «Imagen») y debajo las extras, que la carta
 * muestra en un carrusel grande. Cada cambio se guarda al instante; no depende del botón Guardar del modal.
 */
export function GaleriaProducto({ productoId, principalUrl, inicial, puedeEditar }: { productoId: string; principalUrl: string | null; inicial: ImagenProductoAdmin[]; puedeEditar: boolean }) {
  const [imgs, setImgs] = useState(inicial);
  const [error, setError] = useState('');
  const subida = useSubidaArchivo();
  const lleno = imgs.length >= MAX_IMAGENES_EXTRA;

  const aplicar = async (op: () => Promise<{ imagenes: ImagenProductoAdmin[] }>) => {
    setError('');
    try {
      setImgs((await op()).imagenes);
    } catch (e: any) {
      setError(e?.message || 'No se pudo guardar el cambio. Inténtalo de nuevo.');
    }
  };

  const elegir = (e: React.ChangeEvent<HTMLInputElement>) => {
    const archivos = Array.from(e.target.files ?? []).slice(0, MAX_IMAGENES_EXTRA - imgs.length);
    e.target.value = '';
    if (archivos.length === 0) return;
    void subida.ejecutar(async () => {
      const ids: string[] = [];
      for (const a of archivos) ids.push((await catalogoApi.subirFoto(a)).id);
      setImgs((await catalogoApi.agregarImagenes(productoId, ids)).imagenes);
    });
  };

  const mover = (i: number, d: -1 | 1) => {
    const ids = imgs.map((x) => x.id);
    [ids[i], ids[i + d]] = [ids[i + d], ids[i]];
    void aplicar(() => catalogoApi.ordenarImagenes(productoId, ids));
  };

  const mini: React.CSSProperties = { width: 88, height: 88, objectFit: 'cover', borderRadius: 10, background: 'var(--cp-sand)', border: '1px solid var(--cp-line)' };
  const tactil: React.CSSProperties = { minHeight: 44, minWidth: 44 };

  return (
    <section className="ep-sec" aria-label="Más imágenes">
      <h3 className="ep-h">Más imágenes</h3>
      <div className="eo-micro">Se ven en la carta como un carrusel grande, por ejemplo los colores de un termo. La primera es la imagen principal.</div>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexWrap: 'wrap', gap: 10 }}>
        {principalUrl && (
          <li style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'center' }}>
            <img src={principalUrl} alt="Imagen principal" style={mini} loading="lazy" />
            <span className="eo-micro">Principal</span>
          </li>
        )}
        {imgs.map((im, i) => (
          <li key={im.id} style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'center' }}>
            <img src={im.url ?? '/logo.png'} alt={`Imagen extra ${i + 1}`} style={mini} loading="lazy" />
            {puedeEditar && (
              <span style={{ display: 'flex', gap: 4 }}>
                <button type="button" className="eo-btn eo-mini" style={tactil} aria-label={`Subir la imagen ${i + 1}`} disabled={i === 0} onClick={() => mover(i, -1)}>▲</button>
                <button type="button" className="eo-btn eo-mini" style={tactil} aria-label={`Bajar la imagen ${i + 1}`} disabled={i === imgs.length - 1} onClick={() => mover(i, 1)}>▼</button>
                <button type="button" className="eo-btn eo-mini ep-quitar" style={tactil} aria-label={`Quitar la imagen ${i + 1}`} onClick={() => void aplicar(() => catalogoApi.quitarImagen(productoId, im.id))}>Quitar</button>
              </span>
            )}
          </li>
        ))}
      </ul>
      {puedeEditar && (
        <div className="ep-botones">
          <label className="eo-btn ep-subir" style={tactil} aria-disabled={lleno || subida.subiendo}>
            {subida.subiendo ? 'Subiendo imágenes…' : 'Agregar imágenes'}
            <input type="file" accept="image/*" multiple onChange={elegir} disabled={lleno || subida.subiendo} className="ep-oculto" aria-label="Agregar imágenes" />
          </label>
          <span className="eo-micro">{imgs.length} de {MAX_IMAGENES_EXTRA}{lleno ? ' · ya no caben más' : ''}</span>
        </div>
      )}
      <IndicadorSubida estado={subida.estado} error={subida.error} onReintentar={subida.reintentar} />
      {error && <div role="alert" className="eo-error">{error}</div>}
    </section>
  );
}
