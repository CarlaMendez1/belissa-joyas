import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Configuracion } from './configuracion.entity.js';
import { AuditoriaService } from '../auditoria/auditoria.service.js';
import { esHoraValida } from '../common/horario-retiro.js';
import { AccionAuditoria } from '../auditoria/log-auditoria.entity.js';

export const CLAVE_STOCK_MINIMO = 'stock_minimo';
export const MAX_STOCK_MINIMO = 999;

@Injectable()
export class ConfiguracionService {
  constructor(
    @InjectRepository(Configuracion)
    private readonly repo: Repository<Configuracion>,
    private readonly auditoriaService: AuditoriaService,
  ) {}

  findAll() {
    return this.repo.find();
  }

  async findByClave(clave: string): Promise<string> {
    const config = await this.repo.findOneBy({ clave });
    if (!config) throw new NotFoundException(`Configuración '${clave}' no encontrada`);
    return config.valor;
  }

  /** Lee un valor numérico; si falta o no es un número, devuelve el valor por defecto. */
  async obtenerNumero(clave: string, porDefecto: number): Promise<number> {
    const config = await this.repo.findOneBy({ clave });
    const n = Number(config?.valor);
    return config && config.valor.trim() !== '' && Number.isFinite(n) ? n : porDefecto;
  }

  async actualizar(clave: string, valor: string, id_usuario_admin?: number) {
    const config = await this.repo.findOneBy({ clave });
    if (!config) throw new NotFoundException(`Configuración '${clave}' no encontrada`);
    if (clave === CLAVE_STOCK_MINIMO) {
      const n = Number(valor);
      if (String(valor).trim() === '' || !Number.isInteger(n) || n < 0 || n > MAX_STOCK_MINIMO) {
        throw new BadRequestException(`El stock mínimo debe ser un número entero entre 0 y ${MAX_STOCK_MINIMO}`);
      }
      valor = String(n);
    }
    if (clave === 'retiro_local_hora_desde' || clave === 'retiro_local_hora_hasta') {
      if (!esHoraValida(String(valor))) throw new BadRequestException('La hora debe tener formato HH:MM (por ejemplo 10:00)');
      valor = String(valor).trim();
      const otraClave = clave === 'retiro_local_hora_desde' ? 'retiro_local_hora_hasta' : 'retiro_local_hora_desde';
      const otra = await this.repo.findOneBy({ clave: otraClave });
      if (otra && esHoraValida(otra.valor)) {
        const [desde, hasta] = clave === 'retiro_local_hora_desde' ? [valor, otra.valor] : [otra.valor, valor];
        if (desde >= hasta) throw new BadRequestException('La hora de apertura debe ser anterior a la de cierre');
      }
    }
    const valorAnterior = config.valor;
    config.valor = valor;
    const guardada = await this.repo.save(config);

    // La clave es texto, así que va en el detalle (id_entidad queda vacío).
    await this.auditoriaService.registrar({
      id_usuario: id_usuario_admin,
      accion: AccionAuditoria.EDITAR,
      entidad: 'Configuracion',
      id_entidad: null,
      datos_anteriores: { clave, valor: valorAnterior },
      datos_nuevos: { clave, valor: guardada.valor },
    });
    return guardada;
  }
}
