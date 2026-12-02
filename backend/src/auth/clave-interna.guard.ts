import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { timingSafeEqual } from 'crypto';

/**
 * Protege los endpoints que solo debe llamar el servidor del frontend (por ejemplo, el
 * ingreso con Google, que ya verificó la identidad con Google). Exige el encabezado
 * x-clave-interna igual a INTERNAL_API_KEY. Si la variable no está definida, rechaza todo:
 * es preferible que Google no ande a que cualquiera pueda entrar como otra persona.
 */
@Injectable()
export class ClaveInternaGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const esperada = process.env.INTERNAL_API_KEY;
    const recibida = context.switchToHttp().getRequest().headers['x-clave-interna'];
    if (!esperada || typeof recibida !== 'string') throw new UnauthorizedException();

    const a = Buffer.from(esperada);
    const b = Buffer.from(recibida);
    if (a.length !== b.length || !timingSafeEqual(a, b)) throw new UnauthorizedException();
    return true;
  }
}
