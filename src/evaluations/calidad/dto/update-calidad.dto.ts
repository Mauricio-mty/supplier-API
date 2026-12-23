import { PartialType } from '@nestjs/mapped-types';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { CreateCalidadDto } from './create-calidad.dto';

export class UpdateCalidadDto extends PartialType(CreateCalidadDto) {
  // Solo para integraciones con X-API-Key: permite atribuir la evaluación al
  // usuario que la realizó. Con JWT, el nombre del token siempre tiene prioridad.
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  evaluado_por?: string;
}
