import { IsNumber, IsPositive, IsOptional, IsArray, IsInt, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class CrearVarianteDto {
  @IsNumber()
  @IsPositive()
  @Type(() => Number)
  id_producto: number;

  @IsNumber()
  @IsPositive()
  @Type(() => Number)
  precio_venta: number;

  @IsInt({ message: 'El stock debe ser un número entero' })
  @Min(0, { message: 'El stock no puede ser negativo' })
  @IsOptional()
  @Type(() => Number)
  stock_disponible?: number;

  @IsArray()
  @IsOptional()
  caracteristicas?: number[];
}