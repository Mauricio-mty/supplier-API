import {
  Controller,
  Post,
  Body,
  UseGuards,
  Req,
  Get,
  Param,
  Put,
  ParseUUIDPipe,
  Query,
} from '@nestjs/common';
import { BodegaService } from './bodega.service';
import { CreateBodegaDto } from './dto/create-bodega.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth-guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { UserRole } from '../../auth/enums/role.enum';
import { UpdateBodegaDto } from './dto/update-bodega.dto';
import { BodegaReadAuthGuard } from './guards/bodega-read-auth.guard';

@Controller('bodega-evaluations')
export class BodegaController {
  constructor(private readonly bodegaService: BodegaService) {}

  // 🚚 Carga de datos (Creación de evaluación)
  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.EMPLEADO)
  async create(
    @Body() createBodegaDto: CreateBodegaDto,
    @Req() req: { user: { nombre: string } },
  ) {
    // req.user.nombre se obtiene del JWT de forma segura
    const usuarioNombre = req.user.nombre;
    return this.bodegaService.create(createBodegaDto, usuarioNombre);
  }

  @Get()
  @UseGuards(BodegaReadAuthGuard)
  @Roles(UserRole.EMPLEADO, UserRole.USUARIO)
  async findAll(
    @Query('categorias') categorias?: string,
    @Query('fecha_inicio') fechaInicio?: string,
    @Query('fecha_fin') fechaFin?: string,
  ) {
    return this.bodegaService.findAllOrdersAndEvaluations(
      categorias,
      fechaInicio,
      fechaFin,
    );
  }

  // 🔍 Consulta de datos
  @Get('item/:orderItemId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.EMPLEADO, UserRole.USUARIO)
  async findOne(@Param('orderItemId', ParseUUIDPipe) orderItemId: string) {
    return this.bodegaService.findOneByOrderItem(orderItemId);
  }

  @Put(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.EMPLEADO)
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateBodegaDto: UpdateBodegaDto,
    @Req() req: { user: { nombre: string } },
  ) {
    const usuarioNombre = req.user.nombre;
    return this.bodegaService.update(id, updateBodegaDto, usuarioNombre);
  }

  @Get('pure-list')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.EMPLEADO, UserRole.USUARIO)
  async findPureList() {
    return this.bodegaService.findTableRecords();
  }
}
