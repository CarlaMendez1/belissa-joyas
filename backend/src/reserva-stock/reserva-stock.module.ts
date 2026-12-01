import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Carrito } from '../carrito/carrito.entity.js';
import { ConfiguracionModule } from '../configuracion/configuracion.module.js';
import { ReservaStockService } from './reserva-stock.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Carrito]), ConfiguracionModule],
  providers: [ReservaStockService],
  exports: [ReservaStockService],
})
export class ReservaStockModule {}
