/**
 * Clave de idempotencia por intento: mientras el contenido (`firma`) no cambie se reutiliza, así un reintento tras
 * un corte de red no duplica el pedido. Si el contenido cambia, es otro intento y se genera una nueva.
 * Quien la usa pone `ref.current = null` al terminar bien.
 */
export function nuevaClaveIdempotencia(): string {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `idem-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
}

export function claveIdempotenciaPedido(ref: { current: { firma: string; clave: string } | null }, firma: string): string {
  if (!ref.current || ref.current.firma !== firma) ref.current = { firma, clave: nuevaClaveIdempotencia() };
  return ref.current.clave;
}
