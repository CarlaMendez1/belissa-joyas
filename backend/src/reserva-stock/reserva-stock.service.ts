import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { Carrito } from '../carrito/carrito.entity.js';
import { ConfiguracionService } from '../configuracion/configuracion.service.js';

export const CLAVE_RESERVA_MINUTOS = 'tiempo_reserva_stock_minutos';
export const CLAVE_RESERVA_MAX_UNIDADES = 'reserva_max_unidades_por_producto';
export const RESERVA_MINUTOS_POR_DEFECTO = 30;
// Sin tope por defecto: la clienta puede reservar lo que haya libre. Si se carga un valor, limita por variante.

// Unidades reservadas por variante: las de carritos que todavía no se compraron
// y cuya reserva sigue vigente. Es independiente del estado "abandonado" del carrito.
export const SQL_RESERVADO_POR_VARIANTE = `
  SELECT i.id_variante, COALESCE(SUM(i.cantidad), 0)::int AS reservado
    FROM item_carrito i
    JOIN carrito c ON c.id_carrito = i.id_carrito
   WHERE c.estado <> 'convertido'
     AND c.reservado_hasta IS NOT NULL
     AND c.reservado_hasta > NOW()
   GROUP BY i.id_variante`;

@Injectable()
export class ReservaStockService {
  constructor(
    @InjectRepository(Carrito) private readonly carritoRepo: Repository<Carrito>,
    private readonly configuracionService: ConfiguracionService,
  ) {}

  async minutos(): Promise<number> {
    const n = await this.configuracionService.obtenerNumero(CLAVE_RESERVA_MINUTOS, RESERVA_MINUTOS_POR_DEFECTO);
    return n >= 1 ? Math.floor(n) : RESERVA_MINUTOS_POR_DEFECTO;
  }

  /** Tope de unidades por variante, o null si no hay tope (lo normal). */
  async maxUnidades(): Promise<number | null> {
    const n = await this.configuracionService.obtenerNumero(CLAVE_RESERVA_MAX_UNIDADES, 0);
    return n >= 1 ? Math.floor(n) : null;
  }

  /** Unidades reservadas por OTROS carritos para las variantes pedidas. */
  async reservadoPorOtros(
    ids_variante: number[],
    id_carrito_propio: number | null,
    manager?: EntityManager,
  ): Promise<Map<number, number>> {
    if (ids_variante.length === 0) return new Map();
    const m = manager ?? this.carritoRepo.manager;
    const filas: { id_variante: number; reservado: number }[] = await m.query(
      `SELECT i.id_variante, COALESCE(SUM(i.cantidad), 0)::int AS reservado
         FROM item_carrito i
         JOIN carrito c ON c.id_carrito = i.id_carrito
        WHERE c.estado <> 'convertido'
          AND c.reservado_hasta IS NOT NULL
          AND c.reservado_hasta > NOW()
          AND i.id_variante = ANY($1)
          AND c.id_carrito <> $2
        GROUP BY i.id_variante`,
      [ids_variante, id_carrito_propio ?? 0],
    );
    return new Map(filas.map((f) => [Number(f.id_variante), Number(f.reservado)]));
  }

  /** Reserva (o renueva) las unidades del carrito por el tiempo configurado. */
  async renovar(id_carrito: number, manager?: EntityManager): Promise<void> {
    const minutos = await this.minutos();
    const m = manager ?? this.carritoRepo.manager;
    await m.query(`UPDATE carrito SET reservado_hasta = NOW() + ($1 * INTERVAL '1 minute') WHERE id_carrito = $2`, [
      minutos,
      id_carrito,
    ]);
  }

  async liberar(id_carrito: number, manager?: EntityManager): Promise<void> {
    const m = manager ?? this.carritoRepo.manager;
    await m.query(`UPDATE carrito SET reservado_hasta = NULL WHERE id_carrito = $1`, [id_carrito]);
  }

  /**
   * Ejecuta `fn` dentro de una transacción con la fila de la variante bloqueada,
   * así dos clientas que piden lo mismo a la vez se atienden de a una.
   * Recibe el stock real leído con el bloqueo puesto.
   */
  async conBloqueo<T>(
    id_variante: number,
    fn: (manager: EntityManager, stockReal: number) => Promise<T>,
  ): Promise<T> {
    return this.carritoRepo.manager.transaction(async (manager) => {
      const filas: { stock_disponible: number }[] = await manager.query(
        `SELECT stock_disponible FROM variante WHERE id_variante = $1 FOR UPDATE`,
        [id_variante],
      );
      return fn(manager, Number(filas[0]?.stock_disponible ?? 0));
    });
  }
}
