import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';

@Injectable()
export class PurchaseOrderService {
  constructor(private readonly dataSource: DataSource) {}

  async findOne(id: string) {
    const query = `
      SELECT
        po.*,
        q.numero_cotizacion,
        r.numero_requisicion,
        cat.nombre AS category_name,
        s.nombre AS supplier_name,
        s.direccion AS supplier_address,
        s.nombre_contacto AS supplier_contact_name,
        s.telefono AS supplier_phone,
        COALESCE(
          (
            SELECT json_agg(
              json_build_object(
                'id', poi.id,
                'productId', p.id,
                'productName', p.nombre,
                'productCode', p.codigo,
                'unidad', p.unidad,
                'cantidad', poi.cantidad,
                'precioUnitario', poi.precio_unitario,
                'precioTotal', poi.precio_total
              )
            )
            FROM purchase_order_items poi
            JOIN products p ON poi.product_id = p.id
            WHERE poi.purchase_order_id = po.id
          ),
          '[]'::json
        ) AS items
      FROM purchase_orders po
      LEFT JOIN quotations q ON po.quotation_id = q.id
      LEFT JOIN requisitions r ON po.requisition_id = r.id
      LEFT JOIN categories cat ON r.category_id = cat.id
      LEFT JOIN suppliers s ON po.supplier_id = s.id
      WHERE po.numero_orden_compra = $1;
    `;

    const resultado = await this.dataSource.query(query, [id]);

    if (!resultado || resultado.length === 0) {
      throw new NotFoundException(
        `No se encontró la orden de compra con el ID: ${id}`,
      );
    }

    return resultado[0];
  }
}
