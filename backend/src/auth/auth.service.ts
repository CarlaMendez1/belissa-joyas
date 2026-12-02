import { Injectable, ConflictException, UnauthorizedException, BadRequestException, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { UsuarioService } from '../usuario/usuario.service';
import { RegistroDto } from './dto/registro.dto';
import { LoginDto } from './dto/login.dto';
import { RolUsuario, EstadoUsuario } from '../usuario/usuario.entity';
import { EmailService } from '../email/email.service';
import { armarCorreoHtml } from '../email/plantilla-email';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly usuarioService: UsuarioService,
    private readonly jwtService: JwtService,
    private readonly emailService: EmailService,
  ) {}

  // Correo de bienvenida al crear la cuenta. Si falla, el registro no se ve afectado.
  private async enviarBienvenida(usuario: { nombre: string; email: string }) {
    try {
      const url = process.env.FRONTEND_URL;
      const contenido = `Hola ${usuario.nombre}, tu cuenta en Belissa Joyas se creó correctamente. Ya podés iniciar sesión, armar tu carrito y comprar. ¡Gracias por elegirnos!`;
      const html = armarCorreoHtml({
        saludo: `Hola ${usuario.nombre},`,
        parrafos: [
          'Tu cuenta en Belissa Joyas se creó correctamente y ya iniciaste sesión.',
          'Ya podés explorar el catálogo, guardar tus favoritos y comprar cuando quieras.',
        ],
        ...(url ? { boton: { texto: 'Ir a la tienda', url } } : {}),
        pie: '¡Gracias por elegirnos!',
      });
      await this.emailService.enviar(usuario.email, '¡Bienvenido/a a Belissa Joyas!', contenido, html);
    } catch (err) {
      this.logger.warn(`No se pudo enviar el correo de bienvenida a ${usuario.email}: ${(err as Error).message}`);
    }
  }

  async registro(dto: RegistroDto) {
    const email = dto.email.trim().toLowerCase();
    const existe = await this.usuarioService.findByEmail(email);
    if (existe) throw new ConflictException('El email ya está registrado');

    const password_hash = await bcrypt.hash(dto.password, 10);

    const usuario = await this.usuarioService.save({
      nombre: dto.nombre,
      apellido: dto.apellido,
      email,
      password_hash,
      rol: RolUsuario.CLIENTE,
    });

    void this.enviarBienvenida(usuario);
    return this.generarToken(usuario);
  }

  async login(dto: LoginDto) {
    const usuario = await this.usuarioService.findByEmail(dto.email);
    if (!usuario) throw new UnauthorizedException('Credenciales incorrectas');

    const passwordValido = await bcrypt.compare(dto.password, usuario.password_hash);
    if (!passwordValido) throw new UnauthorizedException('Credenciales incorrectas');

    return this.generarToken(usuario);
  }

  async loginConGoogle(datos: { email: string; nombre: string; apellido: string; google_id: string }) {
    const email = datos.email.trim().toLowerCase();
    let usuario = await this.usuarioService.findByEmail(email);

    if (usuario && usuario.google_id && usuario.google_id !== datos.google_id) {
      throw new UnauthorizedException('Esta cuenta ya está vinculada a otra cuenta de Google');
    }

    if (!usuario) {
      usuario = await this.usuarioService.save({
        nombre: datos.nombre,
        apellido: datos.apellido,
        email,
        google_id: datos.google_id,
        rol: RolUsuario.CLIENTE,
      });
      void this.enviarBienvenida(usuario);
    } else if (!usuario.google_id) {
      usuario = await this.usuarioService.save({ ...usuario, google_id: datos.google_id });
    }

    return this.generarToken(usuario);
  }

  /**
   * Recuperación de contraseña sin tablas nuevas: el enlace lleva un token firmado con
   * JWT_SECRET + la contraseña actual de la cuenta. Por eso vence a la hora y, apenas se
   * cambia la contraseña, el mismo enlace deja de servir (un solo uso).
   */
  private secretoRecuperacion(usuario: { password_hash?: string | null }) {
    return `${process.env.JWT_SECRET}.${usuario.password_hash ?? ''}`;
  }

  // Responde siempre lo mismo para no revelar qué correos están registrados.
  async solicitarRecuperacion(email: string) {
    const respuesta = {
      mensaje: 'Si el correo está registrado, te enviamos un enlace para restablecer tu contraseña.',
    };
    const usuario = await this.usuarioService.findByEmail(email);
    if (!usuario || usuario.estado === EstadoUsuario.INACTIVO) return respuesta;

    try {
      const token = this.jwtService.sign(
        { sub: usuario.id_usuario, proposito: 'recuperar-password' },
        { secret: this.secretoRecuperacion(usuario), expiresIn: '1h' },
      );
      const base = (process.env.FRONTEND_URL ?? '').replace(/\/$/, '');
      const enlace = `${base}/restablecer-password?token=${token}`;
      const contenido = `Hola ${usuario.nombre}, recibimos un pedido para restablecer tu contraseña. Ingresá a este enlace (vence en 1 hora): ${enlace}. Si no fuiste vos, ignorá este correo.`;
      const html = armarCorreoHtml({
        saludo: `Hola ${usuario.nombre},`,
        parrafos: [
          'Recibimos un pedido para restablecer la contraseña de tu cuenta en Belissa Joyas.',
          'El enlace vence en 1 hora y solo se puede usar una vez.',
        ],
        boton: { texto: 'Restablecer contraseña', url: enlace },
        pie: 'Si no fuiste vos, ignorá este correo: tu contraseña no cambia.',
      });
      await this.emailService.enviar(usuario.email, 'Restablecer tu contraseña - Belissa Joyas', contenido, html);
    } catch (err) {
      this.logger.warn(`No se pudo enviar el correo de recuperación a ${usuario.email}: ${(err as Error).message}`);
    }
    return respuesta;
  }

  async restablecerPassword(token: string, password: string) {
    const invalido = new BadRequestException('El enlace no es válido o ya venció. Pedí uno nuevo.');
    const datos = this.jwtService.decode(token) as { sub?: number; proposito?: string } | null;
    if (!datos?.sub || datos.proposito !== 'recuperar-password') throw invalido;

    const usuario = await this.usuarioService.findById(datos.sub);
    if (!usuario || usuario.estado === EstadoUsuario.INACTIVO) throw invalido;

    try {
      this.jwtService.verify(token, { secret: this.secretoRecuperacion(usuario) });
    } catch {
      throw invalido;
    }

    const password_hash = await bcrypt.hash(password, 10);
    await this.usuarioService.save({ ...usuario, password_hash });
    return { mensaje: 'Tu contraseña se actualizó. Ya podés iniciar sesión.' };
  }

  private generarToken(usuario: any) {
    const payload = {
      sub:   usuario.id_usuario,
      email: usuario.email,
      rol:   usuario.rol,
    };
    return {
      // La administración vence antes (8 h) que la tienda (24 h): es la cuenta con más poder.
      // El frontend usa los mismos tiempos para cerrar la sesión web (ver NextAuth).
      access_token: this.jwtService.sign(payload, {
        expiresIn: usuario.rol === RolUsuario.ADMINISTRADOR ? '8h' : '24h',
      }),
      usuario: {
        id:       usuario.id_usuario,
        nombre:   usuario.nombre,
        apellido: usuario.apellido,
        email:    usuario.email,
        rol:      usuario.rol,
      },
    };
  }
}
