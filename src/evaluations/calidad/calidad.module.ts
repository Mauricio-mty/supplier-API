import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CalidadService } from './calidad.service';
import { CalidadController } from './calidad.controller';
import { CalidadEvaluation } from './entities/calidad-evaluation.entity';
import { RendimientosModule } from '../rendimiento/rendimiento.module';
import { BodegaModule } from '../bodega/bodega.module';
import { RolesGuard } from '../../auth/guards/roles.guard';

@Module({
  imports: [
    TypeOrmModule.forFeature([CalidadEvaluation]),
    RendimientosModule,
    BodegaModule,
  ], // 👈 Registra la entidad aquí
  controllers: [CalidadController],
  providers: [CalidadService, RolesGuard],
})
export class CalidadModule {}
