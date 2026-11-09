import { Controller, ParseUUIDPipe, UseGuards, Get, Param } from '@nestjs/common';
import { PurchaseOrderService } from './purchase_order.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth-guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { UserRole } from '../auth/enums/role.enum';
import { Roles } from 'src/auth/decorators/roles.decorator';

@Controller('purchase-order')
@UseGuards(JwtAuthGuard, RolesGuard) // 🔒 Ruta protegida global
export class PurchaseOrderController {
  constructor(private readonly purchaseOrderService: PurchaseOrderService) {}

  @Get('/:id')
  @Roles(UserRole.USUARIO) // 🔑 Solo usuarios con rol USUARIO pueden acceder
  async findOne(@Param('id') id: string) {
    return this.purchaseOrderService.findOne(id);
  }
}
