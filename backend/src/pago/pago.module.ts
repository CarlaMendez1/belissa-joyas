import { ReservaStockModule } from '../reserva-stock/reserva-stock.module.js';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Carrito } from '../carrito/carrito.entity.js';
import { ItemCarrito } from '../item-carrito/item-carrito.entity.js';
import { Variante } from '../variante/variante.entity.js';
import { Venta } from '../venta/venta.entity.js';
import { DetalleVenta } from '../venta/detalle-venta.entity.js';
import { Pago } from './pago.entity.js';
import { PagoService } from './pago.service.js';
import { PagoController } from './pago.controller.js';
import { ClienteVipModule } from '../cliente-vip/cliente-vip.module.js';
import { AuditoriaModule } from '../auditoria/auditoria.module.js';
import { EnviosModule } from '../envios/envios.module.js';
import { EmailModule } from '../email/email.module.js';
import { NotificacionModule } from '../notificacion/notificacion.module.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Carrito, ItemCarrito, Variante, Venta, DetalleVenta, Pago]),
    ReservaStockModule,
    ClienteVipModule,
    AuditoriaModule,
    EnviosModule,
    EmailModule,
    NotificacionModule,
  ],
  providers: [PagoService],
  controllers: [PagoController],
})
export class PagoModule {}
