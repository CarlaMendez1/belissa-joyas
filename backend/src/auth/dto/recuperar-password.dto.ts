import { IsEmail, IsString, MinLength } from 'class-validator';

export class OlvidePasswordDto {
  @IsEmail()
  email: string;
}

export class RestablecerPasswordDto {
  @IsString()
  token: string;

  @IsString()
  @MinLength(6)
  password: string;
}
