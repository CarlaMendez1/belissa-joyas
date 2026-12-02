import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Carrito, EstadoCarrito } from './carrito.entity.js';
import { ItemCarrito } from '../item-carrito/item-carrito.entity.js';
import { Variante, EstadoVariante } from '../variante/variante.entity.js';
import { EstadoProducto } from '../producto/producto.entity.js';
import { AgregarItemDto } from './dto/agregar-item.dto.js';
import { ClienteVipService } from '../cliente-vip/cliente-vip.service.js';
import { ReservaStockService } from '../reserva-stock/reserva-stock.service.js';

@Injectable()
export class CarritoService {
  constructor(
    @InjectRepository(Carrito)
    private readonly carritoRepo: Repository<Carrito>,
    @InjectRepository(ItemCarrito)
    private readonly itemRepo: Repository<ItemCarrito>,
    @InjectRepository(Variante)
    private readonly varianteRepo: Repository<Variante>,
    private readonly clienteVipService: ClienteVipService,
    private readonly reservaStock: ReservaStockService,
  ) {}

  private async obtenerOCrearCarritoActivo(id_usuario: number): Promise<Carrito> {
    let carrito = await this.carritoRepo.findOne({
      where: { id_usuario, estado: EstadoCarrito.ACTIVO },
    });
    if (carrito) return carrito;

    const carritoAbandonado = await this.carritoRepo.findOne({
      where: { id_usuario, estado: EstadoCarrito.ABANDONADO },
      order: { fecha_ultima_act: 'DESC' },
    });
    if (carritoAbandonado) {
      carritoAbandonado.estado = EstadoCarrito.ACTIVO;
      return this.carritoRepo.save(carritoAbandonado);
    }

    return this.carritoRepo.save({ id_usuario });
  }

  // Arma la respuesta del carrito incluyendo el descuento VIP, sin modificar
  // lo que se guarda en la base (precio_subtotal sigue siendo el bruto).
  private async armarRespuesta(carrito: Carrito, id_usuario: number) {
    const items = await this.itemRepo.find({
      where: { id_carrito: carrito.id_carrito },
      relations: { variante: { producto: true } },
    });

    const clienteVip = await this.clienteVipService.obtenerPorUsuario(id_usuario);
    const porcentaje_descuento = clienteVip ? Number(clienteVip.nivel.porcentaje_descuento) : 0;
    const subtotal = Number(carrito.precio_subtotal);
    const monto_descuento = Math.round(subtotal * (porcentaje_descuento / 100) * 100) / 100;
    const total_con_descuento = subtotal - monto_descuento;

    return {
      ...carrito,
      items,
      nivel_vip: clienteVip?.nivel?.nombre_nivel || null,
      porcentaje_descuento,
      monto_descuento,
      total_con_descuento,
    };
  }

  async obtenerCarrito(id_usuario: number): Promise<any> {
    const carrito = await this.obtenerOCrearCarritoActivo(id_usuario);
    return this.armarRespuesta(carrito, id_usuario);
  }

  async agregarItem(id_usuario: number, dto: AgregarItemDto): Promise<any> {
    const variante = await this.varianteRepo.findOne({
      where: { id_variante: dto.id_variante },
      relations: { producto: true },
    });
    if (!variante) throw new NotFoundException('Variante no encontrada');
    if (
      variante.estado !== EstadoVariante.ACTIVA ||
      variante.producto?.estado === EstadoProducto.INACTIVO ||
      Number(variante.precio_venta) <= 0
    ) {
      throw new BadRequestException('Este producto ya no está disponible');
    }

    const maximo = await this.reservaStock.maxUnidades();
    if (maximo !== null && dto.cantidad > maximo) {
      throw new BadRequestException(`Podés reservar hasta ${maximo} unidades de cada producto`);
    }

    const carrito = await this.obtenerOCrearCarritoActivo(id_usuario);

    // Con la variante bloqueada: el stock libre es el real menos lo que reservaron OTRAS clientas
    await this.reservaStock.conBloqueo(dto.id_variante, async (manager, stockReal) => {
      const reservadoPorOtros =
        (await this.reservaStock.reservadoPorOtros([dto.id_variante], carrito.id_carrito, manager)).get(
          dto.id_variante,
        ) ?? 0;
      const libre = stockReal - reservadoPorOtros;
      if (libre < dto.cantidad) {
        throw new BadRequestException(
          libre > 0
            ? `Solo ${libre === 1 ? 'hay 1 unidad disponible' : `hay ${libre} unidades disponibles`} de este producto por el momento.`
            : 'No hay unidades disponibles de este producto por el momento. Probá de nuevo en unos minutos.',
        );
      }

      const items = manager.getRepository(ItemCarrito);
      const item = await items.findOne({
        where: { id_carrito: carrito.id_carrito, id_variante: dto.id_variante },
      });
      if (item) {
        item.cantidad = dto.cantidad;
        await items.save(item);
      } else {
        await items.save({
          id_carrito:     carrito.id_carrito,
          id_variante:    dto.id_variante,
          cantidad:       dto.cantidad,
          precio_unitario: Number(variante.precio_venta),
        });
      }
      // Cada vez que la clienta modifica su carrito, la reserva vuelve a empezar
      await this.reservaStock.renovar(carrito.id_carrito, manager);
    });
    return this.recalcularSubtotal(carrito.id_carrito, id_usuario);
  }

  async eliminarItem(id_usuario: number, id_variante: number): Promise<any> {
    const carrito = await this.carritoRepo.findOne({
      where: { id_usuario, estado: EstadoCarrito.ACTIVO },
    });
    if (!carrito) throw new NotFoundException('Carrito no encontrado');
    await this.itemRepo.delete({
      id_carrito: carrito.id_carrito,
      id_variante,
    });
    const quedan = await this.itemRepo.count({ where: { id_carrito: carrito.id_carrito } });
    if (quedan === 0) await this.reservaStock.liberar(carrito.id_carrito);
    return this.recalcularSubtotal(carrito.id_carrito, id_usuario);
  }

  async vaciarCarrito(id_usuario: number): Promise<any> {
    const carrito = await this.carritoRepo.findOne({
      where: { id_usuario, estado: EstadoCarrito.ACTIVO },
    });
    if (!carrito) throw new NotFoundException('Carrito no encontrado');
    await this.itemRepo.delete({ id_carrito: carrito.id_carrito });
    await this.carritoRepo.update(carrito.id_carrito, { precio_subtotal: 0 });
    await this.reservaStock.liberar(carrito.id_carrito);
    return { mensaje: 'Carrito vaciado', id_carrito: carrito.id_carrito };
  }

  private async recalcularSubtotal(id_carrito: number, id_usuario: number): Promise<any> {
    const items = await this.itemRepo.find({ where: { id_carrito }, relations: { variante: true } });
    const subtotal = items.reduce((acc, i) => acc + Number(i.precio_unitario) * i.cantidad, 0);
    await this.carritoRepo.update(id_carrito, { precio_subtotal: subtotal });
    const carrito = await this.carritoRepo.findOneBy({ id_carrito });
    if (!carrito) throw new NotFoundException('Carrito no encontrado');
    return this.armarRespuesta(carrito, id_usuario);
  }
}
