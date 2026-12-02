import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service';
import { UsuarioService } from '../usuario/usuario.service';
import { JwtService } from '@nestjs/jwt';
import { ConflictException, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { RolUsuario } from '../usuario/usuario.entity';
import { EmailService } from '../email/email.service';
import { BadRequestException } from '@nestjs/common';

jest.mock('bcrypt');

describe('AuthService', () => {
  let authService: AuthService;

  const mockUsuarioService = {
    findById: jest.fn(),
    findByEmail: jest.fn(),
    save: jest.fn(),
  };

  const mockEmailService = {
    enviar: jest.fn().mockResolvedValue(true),
  };

  const mockJwtService = {
    sign: jest.fn().mockReturnValue('mock-token-jwt'),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: UsuarioService, useValue: mockUsuarioService },
        { provide: JwtService, useValue: mockJwtService },
        { provide: EmailService, useValue: mockEmailService },
      ],
    }).compile();

    authService = module.get<AuthService>(AuthService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('registro()', () => {
    it('debe registrar un usuario nuevo y retornar un token', async () => {
      mockUsuarioService.findByEmail.mockResolvedValue(null);
      (bcrypt.hash as jest.Mock).mockResolvedValue('hashed-password');
      mockUsuarioService.save.mockResolvedValue({
        id_usuario: 1,
        nombre: 'Carla',
        apellido: 'Mendez',
        email: 'carla@belissa.com',
        rol: RolUsuario.CLIENTE,
      });

      const result = await authService.registro({
        nombre: 'Carla',
        apellido: 'Mendez',
        email: 'carla@belissa.com',
        password: '123456',
      });

      expect(result.access_token).toBe('mock-token-jwt');
      expect(mockUsuarioService.save).toHaveBeenCalledWith(expect.objectContaining({
        email: 'carla@belissa.com',
        password_hash: 'hashed-password',
      }));
    });

    it('envía un correo de bienvenida al registrarse', async () => {
      mockUsuarioService.findByEmail.mockResolvedValue(null);
      (bcrypt.hash as jest.Mock).mockResolvedValue('hashed-password');
      mockUsuarioService.save.mockResolvedValue({ id_usuario: 1, nombre: 'Carla', email: 'carla@belissa.com', rol: RolUsuario.CLIENTE });

      await authService.registro({ nombre: 'Carla', apellido: 'Mendez', email: 'carla@belissa.com', password: '123456' });
      await new Promise((r) => setImmediate(r));

      expect(mockEmailService.enviar).toHaveBeenCalledTimes(1);
      expect(mockEmailService.enviar).toHaveBeenCalledWith(
        'carla@belissa.com',
        expect.stringContaining('Belissa Joyas'),
        expect.stringContaining('Carla'),
        expect.stringContaining('#3B2F2A'),
      );
    });

    it('el registro funciona aunque falle el envío del correo de bienvenida', async () => {
      mockUsuarioService.findByEmail.mockResolvedValue(null);
      (bcrypt.hash as jest.Mock).mockResolvedValue('hashed-password');
      mockUsuarioService.save.mockResolvedValue({ id_usuario: 1, nombre: 'Carla', email: 'carla@belissa.com', rol: RolUsuario.CLIENTE });
      mockEmailService.enviar.mockRejectedValueOnce(new Error('sin servicio'));

      const result = await authService.registro({ nombre: 'Carla', apellido: 'Mendez', email: 'carla@belissa.com', password: '123456' });
      await new Promise((r) => setImmediate(r));

      expect(result.access_token).toBe('mock-token-jwt');
    });

    it('no envía correo de bienvenida si el email ya existe', async () => {
      mockUsuarioService.findByEmail.mockResolvedValue({ id_usuario: 1 });
      await expect(authService.registro({ nombre: 'C', apellido: 'M', email: 'x@y.com', password: '123456' })).rejects.toThrow();
      expect(mockEmailService.enviar).not.toHaveBeenCalled();
    });

    it('debe lanzar ConflictException si el email ya existe', async () => {
      mockUsuarioService.findByEmail.mockResolvedValue({ id_usuario: 1 });

      await expect(authService.registro({
        nombre: 'Carla',
        apellido: 'Mendez',
        email: 'carla@belissa.com',
        password: '123456',
      })).rejects.toThrow(ConflictException);
    });
  });

  describe('login()', () => {
    it('debe retornar un token si las credenciales son correctas', async () => {
      mockUsuarioService.findByEmail.mockResolvedValue({
        id_usuario: 1,
        email: 'carla@belissa.com',
        password_hash: 'hashed-password',
        rol: RolUsuario.CLIENTE,
      });
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);

      const result = await authService.login({
        email: 'carla@belissa.com',
        password: '123456',
      });

      expect(result.access_token).toBe('mock-token-jwt');
      expect(bcrypt.compare).toHaveBeenCalledWith('123456', 'hashed-password');
    });

    it('debe lanzar UnauthorizedException si el email no existe', async () => {
      mockUsuarioService.findByEmail.mockResolvedValue(null);

      await expect(authService.login({
        email: 'inexistente@belissa.com',
        password: '123456',
      })).rejects.toThrow(UnauthorizedException);
    });

    it('debe lanzar UnauthorizedException si la contraseña es incorrecta', async () => {
      mockUsuarioService.findByEmail.mockResolvedValue({
        id_usuario: 1,
        email: 'carla@belissa.com',
        password_hash: 'hashed-password',
      });
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);

      await expect(authService.login({
        email: 'carla@belissa.com',
        password: 'password-equivocado',
      })).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('loginConGoogle()', () => {
    const datosGoogle = {
      email: 'carla@gmail.com',
      nombre: 'Carla',
      apellido: 'Mendez',
      google_id: 'google-12345',
    };

    it('debe crear un usuario nuevo si el email de Google no existe en la base', async () => {
      mockUsuarioService.findByEmail.mockResolvedValue(null);
      mockUsuarioService.save.mockResolvedValue({
        id_usuario: 2,
        ...datosGoogle,
        rol: RolUsuario.CLIENTE,
      });

      const result = await authService.loginConGoogle(datosGoogle);
      await new Promise((r) => setImmediate(r));

      expect(result.access_token).toBe('mock-token-jwt');
      expect(mockUsuarioService.save).toHaveBeenCalledWith(expect.objectContaining({
        google_id: 'google-12345',
      }));
      expect(mockEmailService.enviar).toHaveBeenCalledTimes(1);
    });

    it('debe vincular la cuenta si el email existe pero no tiene google_id', async () => {
      const usuarioExistente = {
        id_usuario: 3,
        email: 'carla@gmail.com',
        nombre: 'Carla',
        rol: RolUsuario.CLIENTE,
      };
      mockUsuarioService.findByEmail.mockResolvedValue(usuarioExistente);
      mockUsuarioService.save.mockResolvedValue({
        ...usuarioExistente,
        google_id: 'google-12345',
      });

      const result = await authService.loginConGoogle(datosGoogle);

      expect(result.access_token).toBe('mock-token-jwt');
      expect(mockUsuarioService.save).toHaveBeenCalledWith(expect.objectContaining({
        google_id: 'google-12345',
      }));
    });

    it('debe simplemente loguear si el usuario ya existe y ya tiene google_id', async () => {
      mockUsuarioService.findByEmail.mockResolvedValue({
        id_usuario: 4,
        email: 'carla@gmail.com',
        google_id: 'google-12345',
        rol: RolUsuario.CLIENTE,
      });

      const result = await authService.loginConGoogle(datosGoogle);

      expect(result.access_token).toBe('mock-token-jwt');
      expect(mockUsuarioService.save).not.toHaveBeenCalled();
    });
  });

  describe('duración del token', () => {
    const usuario = (rol: RolUsuario) => ({ id_usuario: 7, email: 'x@x.com', nombre: 'N', apellido: 'A', rol, password_hash: 'h' });

    it('el token de un cliente dura 24 horas y el de un administrador 8 horas', async () => {
      const generar = (authService as any).generarToken.bind(authService);
      generar(usuario(RolUsuario.CLIENTE));
      expect(mockJwtService.sign).toHaveBeenLastCalledWith(expect.objectContaining({ rol: RolUsuario.CLIENTE }), { expiresIn: '24h' });
      generar(usuario(RolUsuario.ADMINISTRADOR));
      expect(mockJwtService.sign).toHaveBeenLastCalledWith(expect.objectContaining({ rol: RolUsuario.ADMINISTRADOR }), { expiresIn: '8h' });
    });
  });

  describe('recuperación de contraseña', () => {
    const real = new JwtService({});
    const usuario = { id_usuario: 7, nombre: 'Carla', email: 'carla@belissa.com', password_hash: 'hash-viejo', estado: 'activo' };
    let service: AuthService;

    beforeEach(() => {
      process.env.JWT_SECRET = 'secreto-test';
      process.env.FRONTEND_URL = 'https://tienda.test';
      service = new AuthService(mockUsuarioService as any, real, mockEmailService as any);
    });

    const tokenDe = (u: any, opciones: any = {}) =>
      real.sign({ sub: u.id_usuario, proposito: 'recuperar-password' }, { secret: `secreto-test.${u.password_hash}`, expiresIn: '1h', ...opciones });

    it('PU-REC-01: envía el enlace por correo si el email existe', async () => {
      mockUsuarioService.findByEmail.mockResolvedValue(usuario);
      const r = await service.solicitarRecuperacion(usuario.email);
      expect(mockEmailService.enviar).toHaveBeenCalledTimes(1);
      expect(mockEmailService.enviar.mock.calls[0][2]).toContain('https://tienda.test/restablecer-password?token=');
      expect(r.mensaje).toContain('Si el correo está registrado');
    });

    it('PU-REC-02: responde igual y no envía nada si el email no existe', async () => {
      mockUsuarioService.findByEmail.mockResolvedValue(null);
      const r = await service.solicitarRecuperacion('nadie@x.com');
      expect(mockEmailService.enviar).not.toHaveBeenCalled();
      expect(r.mensaje).toContain('Si el correo está registrado');
    });

    it('PU-REC-03: con un enlace válido cambia la contraseña', async () => {
      mockUsuarioService.findById.mockResolvedValue(usuario);
      (bcrypt.hash as jest.Mock).mockResolvedValue('hash-nuevo');
      await service.restablecerPassword(tokenDe(usuario), 'nueva123');
      expect(mockUsuarioService.save).toHaveBeenCalledWith(expect.objectContaining({ password_hash: 'hash-nuevo' }));
    });

    it('PU-REC-04: rechaza un enlace vencido', async () => {
      mockUsuarioService.findById.mockResolvedValue(usuario);
      await expect(service.restablecerPassword(tokenDe(usuario, { expiresIn: '-1s' }), 'nueva123')).rejects.toThrow(BadRequestException);
      expect(mockUsuarioService.save).not.toHaveBeenCalled();
    });

    it('PU-REC-05: el enlace no sirve dos veces (la contraseña ya cambió)', async () => {
      const token = tokenDe(usuario);
      mockUsuarioService.findById.mockResolvedValue({ ...usuario, password_hash: 'hash-nuevo' });
      await expect(service.restablecerPassword(token, 'otra123')).rejects.toThrow(BadRequestException);
    });

    it('PU-REC-06: rechaza un token que no es de recuperación o está alterado', async () => {
      await expect(service.restablecerPassword('basura', 'nueva123')).rejects.toThrow(BadRequestException);
      const sesion = real.sign({ sub: 7, email: 'x' }, { secret: 'secreto-test' });
      await expect(service.restablecerPassword(sesion, 'nueva123')).rejects.toThrow(BadRequestException);
    });
  });

  describe('ingreso con Google y emails (hallazgos H-05, H-06)', () => {
    it('PU-GOO-01: el email se guarda en minúsculas al registrarse', async () => {
      mockUsuarioService.findByEmail.mockResolvedValue(null);
      (bcrypt.hash as jest.Mock).mockResolvedValue('h');
      mockUsuarioService.save.mockResolvedValue({ id_usuario: 1, nombre: 'A', email: 'ana@x.com', rol: RolUsuario.CLIENTE });
      await authService.registro({ nombre: 'A', apellido: 'B', email: 'ANA@x.com ', password: '123456' });
      expect(mockUsuarioService.findByEmail).toHaveBeenCalledWith('ana@x.com');
      expect(mockUsuarioService.save).toHaveBeenCalledWith(expect.objectContaining({ email: 'ana@x.com' }));
    });

    it('PU-GOO-02: rechaza el ingreso si la cuenta ya está vinculada a otro Google', async () => {
      mockUsuarioService.findByEmail.mockResolvedValue({ id_usuario: 1, email: 'ana@x.com', google_id: 'original' });
      await expect(
        authService.loginConGoogle({ email: 'ana@x.com', nombre: 'A', apellido: 'B', google_id: 'otro' }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });
});