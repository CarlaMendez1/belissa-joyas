import { Controller, Post, Body, Get, UseGuards, Request } from '@nestjs/common';
import { AuthService } from './auth.service';
import { RegistroDto } from './dto/registro.dto';
import { LoginDto } from './dto/login.dto';
import { JwtAuthGuard } from './jwt-auth.guard';
import { ClaveInternaGuard } from './clave-interna.guard';
import { LoginGoogleDto } from './dto/login-google.dto';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('registro')
  registro(@Body() dto: RegistroDto) {
    return this.authService.registro(dto);
  }

  @Post('login')
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  // Solo lo llama el servidor del frontend (NextAuth), que ya verificó la identidad con Google
  @UseGuards(ClaveInternaGuard)
  @Post('google')
  loginConGoogle(@Body() body: LoginGoogleDto) {
    return this.authService.loginConGoogle(body);
  }

  // Ruta protegida de prueba
  @UseGuards(JwtAuthGuard)
  @Get('perfil')
  perfil(@Request() req: any) {
    return req.user;
  }
}