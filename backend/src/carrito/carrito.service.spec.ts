import { Test, TestingModule } from '@nestjs/testing';
import { CarritoService } from './carrito.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Carrito, EstadoCarrito } from './carrito.entity';
import { ItemCarrito } from '../item-carrito/item-carrito.entity';
import { Variante } from '../variante/variante.entity';
import { ReservaStockService } from '../reserva-stock/reserva-stock.service';
import { ClienteVipService } from '../cliente-vip/cliente-vip.service';
import { NotFoundException, BadRequestException } from '@nestjs/common';

describe('CarritoService', () => {
  let service: CarritoService;

  // Mocks de Repositorios
  const mockCarritoRepo = {
    findOne: jest.fn(),
    findOneBy: jest.fn(),
    save: jest.fn(),
    update: jest.fn(),
  };

  const mockItemRepo = {
    find: jest.fn(),
    findOne: jest.fn(),
    save: jest.fn(),
    delete: jest.fn(),
    count: jest.fn().mockResolvedValue(1),
  };

  const mockVarianteRepo = {
    findOne: jest.fn(),
  };

  // La reserva: conBloqueo ejecuta el callback con un manager que usa el mismo repo de items
  const fakeManager = { getRepository: () => mockItemRepo };
  const mockReserva = {
    maxUnidades: jest.fn(),
    reservadoPorOtros: jest.fn(),
    renovar: jest.fn(),
    liberar: jest.fn(),
    conBloqueo: jest.fn(),
    stockReal: 10,
  };

  const mockClienteVipService = {
    obtenerPorUsuario: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CarritoService,
        { provide: getRepositoryToken(Carrito), useValue: mockCarritoRepo },
        { provide: getRepositoryToken(ItemCarrito), useValue: mockItemRepo },
        { provide: getRepositoryToken(Variante), useValue: mockVarianteRepo },
        { provide: ClienteVipService, useValue: mockClienteVipService },
        { provide: ReservaStockService, useValue: mockReserva },
      ],
    }).compile();

    service = module.get<CarritoService>(CarritoService);
    jest.clearAllMocks();
    mockReserva.stockReal = 10;
    mockReserva.maxUnidades.mockResolvedValue(5);
    mockReserva.reservadoPorOtros.mockResolvedValue(new Map());
    mockReserva.conBloqueo.mockImplementation(async (_id: number, fn: any) => fn(fakeManager, mockReserva.stockReal));
    mockItemRepo.count.mockResolvedValue(1);
  });

  describe('obtenerCarrito() y lógica de recuperación', () => {
    it('debe devolver un carrito activo existente y aplicar el descuento VIP (10%)', async () => {
      // 1. Simulamos un carrito activo
      mockCarritoRepo.findOne.mockResolvedValue({ id_carrito: 1, id_usuario: 1, precio_subtotal: 1000 });
      // 2. Simulamos que tiene 1 item de $1000
      mockItemRepo.find.mockResolvedValue([{ id_item: 10, cantidad: 1, precio_unitario: 1000, variante: {} }]);
      // 3. Simulamos un cliente VIP Plata con 10% de descuento
      mockClienteVipService.obtenerPorUsuario.mockResolvedValue({ nivel: { nombre_nivel: 'Plata', porcentaje_descuento: 10 } });

      const resultado = await service.obtenerCarrito(1);

      expect(resultado.precio_subtotal).toBe(1000); // El bruto no cambia
      expect(resultado.monto_descuento).toBe(100);  // 10% de 1000
      expect(resultado.total_con_descuento).toBe(900); // 1000 - 100
      expect(resultado.nivel_vip).toBe('Plata');
    });

    it('debe recuperar un carrito ABANDONADO si no hay uno activo', async () => {
      // Retorna null al buscar ACTIVO
      mockCarritoRepo.findOne.mockResolvedValueOnce(null);
      // Retorna un carrito al buscar ABANDONADO
      const carritoAbandonado = { id_carrito: 2, estado: EstadoCarrito.ABANDONADO, precio_subtotal: 0 };
      mockCarritoRepo.findOne.mockResolvedValueOnce(carritoAbandonado);
      
      // Al guardar, simulamos que le cambia el estado
      mockCarritoRepo.save.mockResolvedValue({ ...carritoAbandonado, estado: EstadoCarrito.ACTIVO });
      mockItemRepo.find.mockResolvedValue([]);
      mockClienteVipService.obtenerPorUsuario.mockResolvedValue(null);

      const resultado = await service.obtenerCarrito(1);

      expect(mockCarritoRepo.save).toHaveBeenCalledWith(expect.objectContaining({ estado: EstadoCarrito.ACTIVO }));
      expect(resultado.estado).toBe(EstadoCarrito.ACTIVO);
    });

    it('debe crear un carrito nuevo si no hay ni activo ni abandonado', async () => {
      mockCarritoRepo.findOne.mockResolvedValue(null); // Ni activo ni abandonado
      mockCarritoRepo.save.mockResolvedValue({ id_carrito: 3, id_usuario: 1, precio_subtotal: 0 });
      mockItemRepo.find.mockResolvedValue([]);
      mockClienteVipService.obtenerPorUsuario.mockResolvedValue(null);

      await service.obtenerCarrito(1);

      expect(mockCarritoRepo.save).toHaveBeenCalledWith({ id_usuario: 1 });
    });
  });

  describe('agregarItem()', () => {
    it('PU-CRT-20: rechaza una variante dada de baja (hallazgo H-13)', async () => {
      mockVarianteRepo.findOne.mockResolvedValue({ id_variante: 99, estado: 'inactiva', stock_disponible: 5, precio_venta: 500 });
      await expect(service.agregarItem(1, { id_variante: 99, cantidad: 1 })).rejects.toThrow('Este producto ya no está disponible');
      expect(mockItemRepo.save).not.toHaveBeenCalled();
    });

    it('PU-CRT-21: rechaza un producto dado de baja o con precio 0', async () => {
      mockVarianteRepo.findOne.mockResolvedValue({ id_variante: 99, estado: 'activa', producto: { estado: 'inactiva' }, stock_disponible: 5, precio_venta: 500 });
      await expect(service.agregarItem(1, { id_variante: 99, cantidad: 1 })).rejects.toThrow(BadRequestException);
      mockVarianteRepo.findOne.mockResolvedValue({ id_variante: 99, estado: 'activa', stock_disponible: 5, precio_venta: 0 });
      await expect(service.agregarItem(1, { id_variante: 99, cantidad: 1 })).rejects.toThrow(BadRequestException);
    });

    it('debe lanzar NotFoundException si la variante no existe', async () => {
      mockVarianteRepo.findOne.mockResolvedValue(null);
      await expect(service.agregarItem(1, { id_variante: 99, cantidad: 1 })).rejects.toThrow(NotFoundException);
    });

    it('debe lanzar BadRequestException si no hay stock suficiente', async () => {
      mockVarianteRepo.findOne.mockResolvedValue({ id_variante: 99, estado: 'activa', stock_disponible: 2 });
      mockCarritoRepo.findOne.mockResolvedValue({ id_carrito: 1 });
      mockReserva.stockReal = 2;
      // Intentamos agregar 5, pero hay 2
      await expect(service.agregarItem(1, { id_variante: 99, cantidad: 5 })).rejects.toThrow(BadRequestException);
      expect(mockItemRepo.save).not.toHaveBeenCalled();
    });

    it('descuenta lo que otras clientas tienen reservado del stock libre', async () => {
      mockVarianteRepo.findOne.mockResolvedValue({ id_variante: 99, estado: 'activa', stock_disponible: 5, precio_venta: 500 });
      mockCarritoRepo.findOne.mockResolvedValue({ id_carrito: 1 });
      mockReserva.stockReal = 5;
      // Hay 5 en stock pero otra clienta reservó 4: queda 1 libre
      mockReserva.reservadoPorOtros.mockResolvedValue(new Map([[99, 4]]));

      await expect(service.agregarItem(1, { id_variante: 99, cantidad: 2 })).rejects.toThrow(/Solo hay 1 unidad disponible/);
      expect(mockItemRepo.save).not.toHaveBeenCalled();
      expect(mockReserva.renovar).not.toHaveBeenCalled();
    });

    it('avisa que no hay unidades cuando todo el stock está reservado', async () => {
      mockVarianteRepo.findOne.mockResolvedValue({ id_variante: 99, estado: 'activa', stock_disponible: 3, precio_venta: 500 });
      mockCarritoRepo.findOne.mockResolvedValue({ id_carrito: 1 });
      mockReserva.stockReal = 3;
      mockReserva.reservadoPorOtros.mockResolvedValue(new Map([[99, 3]]));
      await expect(service.agregarItem(1, { id_variante: 99, cantidad: 1 })).rejects.toThrow(/No hay unidades disponibles de este producto/);
    });

    it('sin tope configurado, permite pedir cualquier cantidad mientras haya stock libre', async () => {
      mockVarianteRepo.findOne.mockResolvedValue({ id_variante: 99, estado: 'activa', stock_disponible: 50, precio_venta: 500 });
      mockCarritoRepo.findOne.mockResolvedValue({ id_carrito: 1 });
      mockReserva.maxUnidades.mockResolvedValue(null);
      mockReserva.stockReal = 50;
      mockItemRepo.findOne.mockResolvedValue(null);
      mockItemRepo.find.mockResolvedValue([]);
      mockCarritoRepo.findOneBy.mockResolvedValue({ id_carrito: 1, precio_subtotal: 0 });
      mockClienteVipService.obtenerPorUsuario.mockResolvedValue(null);

      await service.agregarItem(1, { id_variante: 99, cantidad: 12 });
      expect(mockItemRepo.save).toHaveBeenCalledWith(expect.objectContaining({ cantidad: 12 }));
      expect(mockReserva.renovar).toHaveBeenCalled();
    });

    it('si hay un tope configurado, lo respeta', async () => {
      mockVarianteRepo.findOne.mockResolvedValue({ id_variante: 99, estado: 'activa', stock_disponible: 50, precio_venta: 500 });
      mockReserva.maxUnidades.mockResolvedValue(5);
      await expect(service.agregarItem(1, { id_variante: 99, cantidad: 6 })).rejects.toThrow(/hasta 5 unidades/);
      expect(mockReserva.conBloqueo).not.toHaveBeenCalled();
    });

    it('debe agregar un item nuevo y recalcular el subtotal', async () => {
      // 1. Variante existe con stock 10 y cuesta $500
      mockVarianteRepo.findOne.mockResolvedValue({ id_variante: 99, estado: 'activa', stock_disponible: 10, precio_venta: 500 });
      // 2. Carrito activo existe
      mockCarritoRepo.findOne.mockResolvedValue({ id_carrito: 1 });
      // 3. El item no estaba en el carrito
      mockItemRepo.findOne.mockResolvedValue(null);
      
      // Mocks para el recalcularSubtotal (simulamos que ahora hay 2 unidades en el carrito)
      mockItemRepo.find.mockResolvedValue([{ cantidad: 2, precio_unitario: 500 }]);
      mockCarritoRepo.findOneBy.mockResolvedValue({ id_carrito: 1, precio_subtotal: 1000 });
      mockClienteVipService.obtenerPorUsuario.mockResolvedValue(null);

      const resultado = await service.agregarItem(1, { id_variante: 99, cantidad: 2 });

      expect(mockItemRepo.save).toHaveBeenCalledWith({
        id_carrito: 1,
        id_variante: 99,
        cantidad: 2,
        precio_unitario: 500,
      });
      expect(mockCarritoRepo.update).toHaveBeenCalledWith(1, { precio_subtotal: 1000 });
      expect(resultado.total_con_descuento).toBe(1000); // 2 * 500 sin VIP
      // la reserva empieza (o se renueva) al modificar el carrito
      expect(mockReserva.renovar).toHaveBeenCalledWith(1, fakeManager);
    });
  });

  describe('eliminarItem() y vaciarCarrito()', () => {
    it('debe eliminar un item específico y recalcular subtotal', async () => {
      mockCarritoRepo.findOne.mockResolvedValue({ id_carrito: 1 });
      mockItemRepo.find.mockResolvedValue([]); // Quedó vacío
      mockCarritoRepo.findOneBy.mockResolvedValue({ id_carrito: 1, precio_subtotal: 0 });
      mockClienteVipService.obtenerPorUsuario.mockResolvedValue(null);

      await service.eliminarItem(1, 99);

      expect(mockItemRepo.delete).toHaveBeenCalledWith({ id_carrito: 1, id_variante: 99 });
      expect(mockCarritoRepo.update).toHaveBeenCalledWith(1, { precio_subtotal: 0 });
    });

    it('debe vaciar el carrito completamente y poner subtotal en 0', async () => {
      mockCarritoRepo.findOne.mockResolvedValue({ id_carrito: 1 });

      const resultado = await service.vaciarCarrito(1);

      expect(mockItemRepo.delete).toHaveBeenCalledWith({ id_carrito: 1 });
      expect(mockCarritoRepo.update).toHaveBeenCalledWith(1, { precio_subtotal: 0 });
      expect(resultado.mensaje).toBe('Carrito vaciado');
    });
  });
});