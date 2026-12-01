import { Injectable, Optional } from '@nestjs/common';
import { Observable } from 'rxjs';
import { EventosGateway } from '../../comun/socket/eventos.gateway';

/** Eventos del panel que cambian lo que dibuja el salón en vivo. */
const PREFIJOS = ['pedido:', 'salon:', 'cocina:comanda', 'reserva', 'plano:'];
export const LATIDO_MS = 20_000;
export const MAX_POR_LLAVE = 3;

/** Canal de solo lectura para la TV sin sesión: avisa «algo cambió» (solo el tipo, sin datos) y late cada 20 s. */
@Injectable()
export class TvEventosService {
  private readonly abiertas = new Map<string, number>();

  constructor(@Optional() private readonly gateway?: EventosGateway) {}

  /** null si la llave ya tiene el máximo de conexiones abiertas. */
  flujo(llaveHash: string): Observable<{ type: string; data: { tipo?: string } }> | null {
    if ((this.abiertas.get(llaveHash) ?? 0) >= MAX_POR_LLAVE) return null;
    this.abiertas.set(llaveHash, (this.abiertas.get(llaveHash) ?? 0) + 1);
    return new Observable((o) => {
      const baja = this.gateway?.escuchar((ev) => {
        if (PREFIJOS.some((p) => ev.startsWith(p))) o.next({ type: 'cambio', data: { tipo: ev.split(':')[0] } });
      });
      const latido = setInterval(() => o.next({ type: 'latido', data: {} }), LATIDO_MS);
      o.next({ type: 'listo', data: {} });
      return () => {
        baja?.();
        clearInterval(latido);
        const n = (this.abiertas.get(llaveHash) ?? 1) - 1;
        if (n <= 0) this.abiertas.delete(llaveHash);
        else this.abiertas.set(llaveHash, n);
      };
    });
  }
}
