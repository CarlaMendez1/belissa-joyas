import { IsNumber, IsPositive, IsOptional, IsArray, IsInt, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class CrearVarianteDto {
  @IsNumber()
  @IsPositive()
  @Type(() => Number)
  id_producto: number;

  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'El precio debe tener hasta 2 decimales' })
  @Min(0.01, { message: 'El precio debe ser de al menos $0,01' })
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