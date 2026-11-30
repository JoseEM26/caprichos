import { IndicadorSubida } from '../../comun/IndicadorSubida';
import { useSubidaArchivo } from '../../comun/useSubidaArchivo';
import { ofertasApi } from './ofertasApi';

/** Foto opcional de una promoción (se ve en la carta). Sube al servidor y avisa con la url y el id del archivo. */
export function CampoFotoOferta({
  url,
  alCambiar,
  etiqueta = 'Foto de la promoción (opcional)',
  letra = '🎁',
}: {
  url: string | null;
  alCambiar: (url: string | null, archivoId: string | null) => void;
  etiqueta?: string;
  /** Lo que se ve cuando aún no hay foto. */
  letra?: string;
}) {
  const subida = useSubidaArchivo();
  const elegir = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    void subida.ejecutar(async () => {
      const res = await ofertasApi.subirFoto(file);
      alCambiar(res.url, res.id);
    });
  };
  return (
    <div data-testid="campo-foto-oferta">
      <div style={{ fontWeight: 700, fontSize: '13px', marginBottom: '6px' }}>{etiqueta}</div>
      <div style={{ display: 'flex', gap: '14px', alignItems: 'center' }}>
        {url ? (
          <div style={{ width: '80px', height: '80px', borderRadius: '10px', overflow: 'hidden', flex: 'none' }}>
            <img src={url} alt="Vista previa" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          </div>
        ) : (
          <div style={{ width: '80px', height: '80px', borderRadius: '10px', background: 'var(--cp-gold)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '30px', flex: 'none' }}>
            {letra}
          </div>
        )}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', minHeight: '36px', padding: '0 12px', borderRadius: '8px', border: '1.5px solid var(--cp-navy)', fontWeight: 700, fontSize: '12px', cursor: 'pointer' }}>
            {subida.subiendo ? 'Subiendo imagen…' : url ? 'Cambiar foto' : 'Subir foto'}
            <input type="file" accept="image/*" onChange={elegir} disabled={subida.subiendo} style={{ display: 'none' }} />
          </label>
          <IndicadorSubida estado={subida.estado} error={subida.error} onReintentar={subida.reintentar} />
          {url && (
            <button type="button" onClick={() => alCambiar(null, null)} style={{ border: 0, background: 'transparent', color: 'var(--cp-rust)', fontSize: '11px', fontWeight: 700, cursor: 'pointer', textAlign: 'left' }}>
              Quitar foto
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
