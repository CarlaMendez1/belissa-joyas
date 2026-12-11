import { IsInt, IsString, IsOptional, IsNotEmpty, MaxLength } from 'class-validator';
import { Type, Transform } from 'class-transformer';

export class CrearProductoDto {
  @IsInt()
  @Type(() => Number)
  id_subcategoria: number;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'El nombre no puede estar vacío' })
  @MaxLength(150)
  nombre: string;

  @IsString()
  @IsOptional()
  descripcion?: string;
}
