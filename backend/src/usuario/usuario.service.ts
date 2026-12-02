import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Usuario } from './usuario.entity';

@Injectable()
export class UsuarioService {
  constructor(
    @InjectRepository(Usuario)
    private readonly repo: Repository<Usuario>,
  ) {}

  findAll(): Promise<Usuario[]> {
    return this.repo.find();
  }

  findById(id: number): Promise<Usuario | null> {
    return this.repo.findOneBy({ id_usuario: id });
  }

  findByEmail(email: string): Promise<Usuario | null> {
    // Sin distinguir mayúsculas: ANA@x.com y ana@x.com son la misma cuenta
    return this.repo
      .createQueryBuilder('u')
      .where('LOWER(u.email) = LOWER(:email)', { email: (email ?? '').trim() })
      .getOne();
  }

  save(usuario: Partial<Usuario>): Promise<Usuario> {
    return this.repo.save(usuario);
  }
}
