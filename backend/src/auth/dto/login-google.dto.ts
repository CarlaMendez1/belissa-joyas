import { IsEmail, IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class LoginGoogleDto {
  @IsEmail()
  email: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  nombre: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  apellido: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  google_id: string;
}
