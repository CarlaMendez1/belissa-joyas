import { ReservaStockService } from './reserva-stock.service';

describe('ReservaStockService', () => {
  const manager: any = { query: jest.fn(), transaction: jest.fn() };
  const carritoRepo: any = { manager };
  const config: any = { obtenerNumero: jest.fn() };
  let service: ReservaStockService;

  beforeEach(() => {
    jest.resetAllMocks();
    manager.transaction.mockImplementation(async (cb: any) => cb(manager));
    service = new ReservaStockService(carritoRepo, config);
  });

  it('usa 30 minutos y sin tope de unidades por defecto, y respeta lo configurado', async () => {
    config.obtenerNumero.mockImplementation(async (_c: string, def: number) => def);
    expect(await service.minutos()).toBe(30);
    expect(await service.maxUnidades()).toBeNull();

    config.obtenerNumero.mockResolvedValueOnce(8);
    expect(await service.maxUnidades()).toBe(8);

    config.obtenerNumero.mockResolvedValue(45);
    expect(await service.minutos()).toBe(45);

    config.obtenerNumero.mockResolvedValue(0); // valor inválido: vuelve al defecto
    expect(await service.minutos()).toBe(30);
  });

  it('renovar guarda "ahora + minutos configurados" en reservado_hasta, sin tocar el estado del carrito', async () => {
    config.obtenerNumero.mockResolvedValue(30);
    manager.query.mockResolvedValue([]);
    await service.renovar(7);
    const [sql, params] = manager.query.mock.calls[0];
    expect(sql).toContain('SET reservado_hasta');
    expect(sql).not.toContain('estado');
    expect(params).toEqual([30, 7]);
  });

  it('liberar deja la reserva vacía', async () => {
    manager.query.mockResolvedValue([]);
    await service.liberar(7);
    expect(manager.query.mock.calls[0][0]).toContain('reservado_hasta = NULL');
  });

  it('reservadoPorOtros suma por variante, ignora carritos convertidos y el propio', async () => {
    manager.query.mockResolvedValue([{ id_variante: 5, reservado: 3 }]);
    const r = await service.reservadoPorOtros([5, 6], 9);
    const [sql, params] = manager.query.mock.calls[0];
    expect(sql).toContain("c.estado <> 'convertido'");
    expect(sql).toContain('c.reservado_hasta > NOW()');
    expect(sql).toContain('c.id_carrito <> $2');
    expect(params).toEqual([[5, 6], 9]);
    expect(r.get(5)).toBe(3);
    expect(r.get(6)).toBeUndefined();
  });

  it('reservadoPorOtros sin variantes no consulta', async () => {
    expect((await service.reservadoPorOtros([], 1)).size).toBe(0);
    expect(manager.query).not.toHaveBeenCalled();
  });

  it('conBloqueo bloquea la fila de la variante y pasa el stock real al callback', async () => {
    manager.query.mockResolvedValue([{ stock_disponible: 8 }]);
    const fn = jest.fn().mockResolvedValue('ok');
    expect(await service.conBloqueo(3, fn)).toBe('ok');
    expect(manager.query.mock.calls[0][0]).toContain('FOR UPDATE');
    expect(fn).toHaveBeenCalledWith(manager, 8);
  });
});
