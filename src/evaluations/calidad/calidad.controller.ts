import {
  Controller,
  Post,
  Body,
  UseGuards,
  Req,
  Get,
  Param,
  Patch,
  ParseUUIDPipe,
} from '@nestjs/common';
import { CalidadService } from './calidad.service';
import { CreateCalidadDto } from './dto/create-calidad.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth-guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { UserRole } from '../../auth/enums/role.enum';
import { UpdateCalidadDto } from './dto/update-calidad.dto';
import { BodegaReadAuthGuard } from '../bodega/guards/bodega-read-auth.guard';

@Controller('calidad-evaluations')
export class CalidadController {
  constructor(private readonly calidadService: CalidadService) {}

  // 📝 Enviar evaluación de calidad
  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN_CALIDAD)
  async create(
    @Body() createCalidadDto: CreateCalidadDto,
    @Req() req: { user: { nombre: string } },
  ) {
    const usuarioNombre = req.user.nombre; // Extraído de forma segura desde el JWT decodificado
    return this.calidadService.create(createCalidadDto, usuarioNombre);
  }

  // 🔍 Obtener el listado de todos los registros para el panel principal
  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN_CALIDAD, UserRole.USUARIO)
  async findAll() {
    return this.calidadService.findAll();
  }

  // 🔍 Obtener los datos específicos de un ítem
  @Get('item/:orderItemId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN_CALIDAD, UserRole.USUARIO)
  async findOne(@Param('orderItemId', ParseUUIDPipe) orderItemId: string) {
    return this.calidadService.findOneByOrderItem(orderItemId);
  }

  @Patch(':id')
  @UseGuards(BodegaReadAuthGuard)
  @Roles(UserRole.ADMIN_CALIDAD)
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateCalidadDto: UpdateCalidadDto,
    @Req() req: { user?: { nombre: string } },
  ) {
    // Con JWT manda siempre el nombre del token; con API key solo se actualiza
    // evaluado_por si la integración lo envía explícitamente.
    const evaluadoPor =
      req.user?.nombre || updateCalidadDto.evaluado_por?.trim();
    return this.calidadService.update(id, updateCalidadDto, evaluadoPor);
  }

  @Get('pure-list')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN_CALIDAD, UserRole.USUARIO)
  async findPureList() {
    return this.calidadService.findTableRecord();
  }
}
