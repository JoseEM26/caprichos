/**
 * Detector de calidad: media móvil de cuadros por segundo (ventana ~3 s). Si bajan de `umbral` de forma sostenida
 * durante `sostenidoS`, avisa una sola vez (nunca vuelve a subir la calidad en la misma sesión).
 */
export interface DetectorFps { muestra: (t: number, dt: number) => boolean; fps: () => number }

export function crearDetectorFps(umbral = 24, ventanaS = 3, sostenidoS = 6): DetectorFps {
  let cola: Array<{ t: number; dt: number }> = [];
  let bajoDesde: number | null = null, avisado = false, media = 60;
  return {
    fps: () => media,
    /** t y dt en segundos. Devuelve true UNA vez, cuando hay que bajar la calidad. */
    muestra(t, dt) {
      if (avisado) return false;
      // Pausa larga (pestaña oculta): se empieza de cero, no cuenta como lentitud
      if (dt > 1) { cola = []; bajoDesde = null; return false; }
      cola.push({ t, dt });
      while (cola.length > 1 && t - cola[0].t > ventanaS) cola.shift();
      const suma = cola.reduce((s, c) => s + c.dt, 0);
      if (suma < ventanaS * 0.8) return false; // ventana todavía incompleta
      media = cola.length / suma;
      if (media >= umbral) { bajoDesde = null; return false; }
      bajoDesde ??= t;
      if (t - bajoDesde >= sostenidoS) { avisado = true; return true; }
      return false;
    },
  };
}
