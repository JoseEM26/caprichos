import { useEffect, useState } from 'react';
import { cortesiasApi } from './cortesiasApi';

/** AAAA-MM-DD → DD/MM */
const diaMes = (fecha: string) => `${fecha.slice(8, 10)}/${fecha.slice(5, 7)}`;

/**
 * Aviso (no bloquea) si el cliente del pedido ya recibió su cortesía de cumpleaños este año.
 * Montar solo cuando el motivo es «Cumpleaños». Si la consulta falla, no muestra nada.
 */
export function NotaCumpleanosPrevio({ pedidoId }: { pedidoId: string }) {
  const [fecha, setFecha] = useState<string | null>(null);

  useEffect(() => {
    let montado = true;
    setFecha(null);
    cortesiasApi
      .cumpleanosPrevia(pedidoId)
      .then((r) => {
        if (montado && r.yaRecibio && r.fecha) setFecha(r.fecha);
      })
      .catch(() => {});
    return () => {
      montado = false;
    };
  }, [pedidoId]);

  if (!fecha) return null;
  return (
    <p role="status" className="ad-aviso" style={{ margin: 0, fontWeight: 700 }}>
      Ya recibió su cortesía de cumpleaños este año ({diaMes(fecha)}). Puedes darla igual.
    </p>
  );
}
