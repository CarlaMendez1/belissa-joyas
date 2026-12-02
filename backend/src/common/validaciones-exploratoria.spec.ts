import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { BadRequestException } from '@nestjs/common';
import { CrearCategoriaDto } from '../categoria/dto/crear-categoria.dto';
import { CrearProductoDto } from '../producto/dto/crear-producto.dto';
import { CrearSubcategoriaDto } from '../subcategoria/dto/crear-subcategoria.dto';
import { CrearVarianteDto } from '../variante/dto/crear-variante.dto';
import { LoginGoogleDto } from '../auth/dto/login-google.dto';
import { VarianteController } from '../variante/variante.controller';

const errores = async (Clase: any, datos: object) => (await validate(plainToInstance(Clase, datos))).length;

describe('Validaciones surgidas de la prueba exploratoria', () => {
  it('PU-VAL-01: los nombres vacíos o de solo espacios se rechazan (H-04)', async () => {
    expect(await errores(CrearCategoriaDto, { nombre: '' })).toBeGreaterThan(0);
    expect(await errores(CrearCategoriaDto, { nombre: '   ' })).toBeGreaterThan(0);
    expect(await errores(CrearProductoDto, { id_subcategoria: 1, nombre: '  ' })).toBeGreaterThan(0);
    expect(await errores(CrearSubcategoriaDto, { id_categoria: 1, nombre: '' })).toBeGreaterThan(0);
    expect(await errores(CrearCategoriaDto, { nombre: 'Anillos' })).toBe(0);
  });

  it('PU-VAL-02: la subcategoría exige una categoría numérica (H-03)', async () => {
    expect(await errores(CrearSubcategoriaDto, { nombre: 'Compromiso' })).toBeGreaterThan(0);
    expect(await errores(CrearSubcategoriaDto, { id_categoria: 2, nombre: 'Compromiso' })).toBe(0);
  });

  it('PU-VAL-03: el precio de una variante debe ser de al menos un centavo y tener 2 decimales (H-13)', async () => {
    expect(await errores(CrearVarianteDto, { id_producto: 1, precio_venta: 0.001 })).toBeGreaterThan(0);
    expect(await errores(CrearVarianteDto, { id_producto: 1, precio_venta: 0 })).toBeGreaterThan(0);
    expect(await errores(CrearVarianteDto, { id_producto: 1, precio_venta: 1500.5 })).toBe(0);
  });

  it('PU-VAL-04: el ingreso con Google valida el cuerpo (H-07 y H-08)', async () => {
    expect(await errores(LoginGoogleDto, {})).toBeGreaterThan(0);
    expect(await errores(LoginGoogleDto, { email: 'notanemail', nombre: 'A', apellido: 'B', google_id: '1' })).toBeGreaterThan(0);
    expect(await errores(LoginGoogleDto, { email: 'a@b.com', nombre: 'A', apellido: 'B', google_id: '1' })).toBe(0);
  });

  it('PU-VAL-05: el stock acepta "cantidad" o "stock_disponible" y avisa si falta (H-12)', () => {
    const service = { actualizarStock: jest.fn() };
    const ctrl = new VarianteController(service as any, {} as any);
    const req = { user: { id_usuario: 1 } };
    ctrl.actualizarStock('3', { stock_disponible: 7 }, req);
    ctrl.actualizarStock('3', { cantidad: 4 }, req);
    expect(service.actualizarStock).toHaveBeenNthCalledWith(1, 3, 7, 1);
    expect(service.actualizarStock).toHaveBeenNthCalledWith(2, 3, 4, 1);
    expect(() => ctrl.actualizarStock('3', {}, req)).toThrow(BadRequestException);
  });
});
