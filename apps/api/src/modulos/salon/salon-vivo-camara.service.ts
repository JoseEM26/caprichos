import { Injectable, Logger } from '@nestjs/common';
import { RedisService } from '../../comun/redis/redis.service';

export type VistaRemota = 'general' | 'cocina' | 'salon' | 'capri';
export const VISTAS_REMOTAS: VistaRemota[] = ['general', 'cocina', 'salon', 'capri'];

const CLAVE = 'salon-vivo:camara-remota';
const TTL_S = 12 * 3600;

/** Vista de cámara que el panel fija para la TV del salón en vivo. Vive en Redis 12 h; sin Redis, en memoria. */
@Injectable()
export class SalonVivoCamaraService {
  private readonly log = new Logger(SalonVivoCamaraService.name);
  // ponytail: respaldo en memoria de un solo proceso; con varias instancias y sin Redis cada una ve la suya.
  private memoria: { vista: VistaRemota; vence: number } | null = null;

  constructor(private readonly redis: RedisService) {}

  private async cliente() {
    try {
      const c = this.redis.obtenerCliente();
      if (c.status !== 'ready') await c.connect().catch(() => undefined);
      return c.status === 'ready' ? c : null;
    } catch {
      return null;
    }
  }

  async leer(): Promise<VistaRemota | null> {
    try {
      const c = await this.cliente();
      if (c) {
        const v = await c.get(CLAVE);
        return VISTAS_REMOTAS.includes(v as VistaRemota) ? (v as VistaRemota) : null;
      }
    } catch (e: any) {
      this.log.warn(`No se pudo leer la cámara remota de Redis: ${e?.message}`);
    }
    return this.memoria && this.memoria.vence > Date.now() ? this.memoria.vista : null;
  }

  /** null = la TV vuelve a decidir sola. */
  async fijar(vista: VistaRemota | null): Promise<VistaRemota | null> {
    this.memoria = vista ? { vista, vence: Date.now() + TTL_S * 1000 } : null;
    try {
      const c = await this.cliente();
      if (c) {
        if (vista) await c.set(CLAVE, vista, 'EX', TTL_S);
        else await c.del(CLAVE);
      }
    } catch (e: any) {
      this.log.warn(`No se pudo guardar la cámara remota en Redis: ${e?.message}`);
    }
    return vista;
  }
}
