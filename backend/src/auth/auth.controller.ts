import { Controller, Post, Body, Get, UseGuards, Request } from '@nestjs/common';
import { AuthService } from './auth.service';
import { RegistroDto } from './dto/registro.dto';
import { LoginDto } from './dto/login.dto';
import { JwtAuthGuard } from './jwt-auth.guard';
import { OlvidePasswordDto, RestablecerPasswordDto } from './dto/recuperar-password.dto';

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

  @Post('olvide-password')
  olvidePassword(@Body() dto: OlvidePasswordDto) {
    return this.authService.solicitarRecuperacion(dto.email);
  }

  @Post('restablecer-password')
  restablecerPassword(@Body() dto: RestablecerPasswordDto) {
    return this.authService.restablecerPassword(dto.token, dto.password);
  }

  @Post('google')
loginConGoogle(@Body() body: { email: string; nombre: string; apellido: string; google_id: string }) {
  return this.authService.loginConGoogle(body);
}

  // Ruta protegida de prueba
  @UseGuards(JwtAuthGuard)
  @Get('perfil')
  perfil(@Request() req: any) {
    return req.user;
  }
}