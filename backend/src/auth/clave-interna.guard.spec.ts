import { UnauthorizedException } from '@nestjs/common';
import { ClaveInternaGuard } from './clave-interna.guard';

const contexto = (clave?: string) =>
  ({ switchToHttp: () => ({ getRequest: () => ({ headers: clave === undefined ? {} : { 'x-clave-interna': clave } }) }) }) as any;

describe('ClaveInternaGuard (protege POST /auth/google)', () => {
  const guard = new ClaveInternaGuard();
  const original = process.env.INTERNAL_API_KEY;
  afterEach(() => {
    process.env.INTERNAL_API_KEY = original;
  });

  it('PU-GOO-03: deja pasar con la clave correcta', () => {
    process.env.INTERNAL_API_KEY = 'clave-secreta';
    expect(guard.canActivate(contexto('clave-secreta'))).toBe(true);
  });

  it('PU-GOO-04: rechaza sin clave o con una clave incorrecta', () => {
    process.env.INTERNAL_API_KEY = 'clave-secreta';
    expect(() => guard.canActivate(contexto())).toThrow(UnauthorizedException);
    expect(() => guard.canActivate(contexto('otra'))).toThrow(UnauthorizedException);
  });

  it('PU-GOO-05: si el servidor no tiene la clave configurada, rechaza todo', () => {
    delete process.env.INTERNAL_API_KEY;
    expect(() => guard.canActivate(contexto(''))).toThrow(UnauthorizedException);
    expect(() => guard.canActivate(contexto('x'))).toThrow(UnauthorizedException);
  });
});
