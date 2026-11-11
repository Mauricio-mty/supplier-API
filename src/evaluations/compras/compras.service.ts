import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { ComprasEvaluation } from './entities/compras-evaluation.entity';
import { CreateComprasDto } from './dto/create-compras.dto';
import { UpdateComprasDto } from './dto/update-compras.dto';
import { RendimientosService } from '../rendimiento/rendimiento.service';

// Fila devuelta por las consultas SQL nativas de evaluación de compras.
type ComprasOrderEvaluationRow = {
  compras_evaluation_id?: string | null;
  numero_orden_compra: string;
  categoria?: string | null;
  fecha_entrega_prevista: Date | null;
  codigo_producto: string;
  nombre_producto: string;
  nombre_proveedor: string;
  order_item_id: string;
  cantidad: number;
  bodega_revisado?: boolean | null;
  bodega_aprobado?: boolean | null;
  fecha_ingreso?: Date | null;
  calidad_revisado?: boolean | null;
  calidad_aprobado?: boolean | null;
  cumple_entrega: string | null;
  cumple_servicio: string | null;
  producto_finalizado: boolean | null;
  fecha_evaluacion: Date | null;
};

@Injectable()
export class ComprasService {
  constructor(
    @InjectRepository(ComprasEvaluation)
    private readonly comprasRepository: Repository<ComprasEvaluation>,
    private readonly dataSource: DataSource,
    private readonly rendimientosService: RendimientosService,
  ) {}

  /**
   * 💾 CARGA DE DATOS: cierre comercial definitivo.
   *
   * - Guarda la evaluación en `compras_evaluations`.
   * - Si `producto_finalizado` es `true`, dispara (crea/actualiza) el cálculo en `rendimientos`.
   */

  async create(
    createComprasDto: CreateComprasDto,
    usuarioNombre: string,
  ): Promise<ComprasEvaluation> {
    const nuevaEvaluacion = this.comprasRepository.create({
      ...createComprasDto,
      evaluado_por: usuarioNombre, // 💡 Inyectado dinámicamente desde el JWT
      // La columna no tiene DEFAULT en la BD, se rellena aquí.
      fecha_evaluacion: createComprasDto.fecha_evaluacion ?? new Date(),
    });
    const guardado = await this.comprasRepository.save(nuevaEvaluacion);

    if (guardado.producto_finalizado) {
      await this.rendimientosService.createFromOrderItemId(
        guardado.purchase_order_item_id,
      );
    }

    return guardado;
  }

  // 🔍 CONSULTA GENERAL: Historial completo para el panel de Compras
  async findAll(): Promise<ComprasOrderEvaluationRow[]> {
    const query = `
      SELECT 
      com.id AS compras_evaluation_id,
          p.numero_orden_compra,
		  cat.nombre AS categoria,
          p.fecha_entrega_prevista,
          pro.codigo AS codigo_producto,
          pro.nombre AS nombre_producto,
          su.nombre AS nombre_proveedor,
          po.id AS order_item_id,
          po.cantidad::float8 AS cantidad,
          ev.revisado AS bodega_revisado,
          ev.ingreso_aprobado AS bodega_aprobado,
          ev.fecha_ingreso,
          cal.revisado AS calidad_revisado,
          cal.cumple_calidad AS calidad_aprobado,
          com.cumple_entrega,
          com.cumple_servicio,
          com.producto_finalizado,
          com.fecha_evaluacion
FROM public.purchase_orders AS p
      INNER JOIN public.requisitions AS r ON p.requisition_id=r.id
	  INNER JOIN public.categories AS cat ON r.category_id=cat.id
      INNER JOIN public.purchase_order_items AS po ON p.id = po.purchase_order_id
      INNER JOIN public.suppliers AS su ON p.supplier_id = su.id
      INNER JOIN public.products AS pro ON po.product_id = pro.id
      LEFT JOIN public.bodega_evaluations AS ev ON po.id = ev.purchase_order_item_id
      LEFT JOIN public.calidad_evaluations AS cal ON po.id = cal.purchase_order_item_id
      LEFT JOIN public.compras_evaluations AS com ON po.id = com.purchase_order_item_id;
    `;
    return (await this.dataSource.query(
      query,
    )) as ComprasOrderEvaluationRow[];
  }

  // 🔍 CONSULTA INDIVIDUAL: Datos de un ítem específico para abrir el formulario
  async findOneByOrderItem(
    orderItemId: string,
  ): Promise<ComprasOrderEvaluationRow> {
    const query = `
      SELECT 
      com.id AS compras_evaluation_id,
          p.numero_orden_compra,
          p.fecha_entrega_prevista,
          pro.codigo AS codigo_producto,
          pro.nombre AS nombre_producto,
          su.nombre AS nombre_proveedor,
          po.id AS order_item_id,
          po.cantidad::float8 AS cantidad,
          ev.revisado AS bodega_revisado,
          ev.ingreso_aprobado AS bodega_aprobado,
          ev.fecha_ingreso,
          cal.revisado AS calidad_revisado,
          cal.cumple_calidad AS calidad_aprobado,
          com.cumple_entrega,
          com.cumple_servicio,
          com.producto_finalizado,
          com.fecha_evaluacion
      FROM public.purchase_orders AS p
      INNER JOIN public.purchase_order_items AS po ON p.id = po.purchase_order_id
      INNER JOIN public.suppliers AS su ON p.supplier_id = su.id
      INNER JOIN public.products AS pro ON po.product_id = pro.id
      LEFT JOIN public.bodega_evaluations AS ev ON po.id = ev.purchase_order_item_id
      LEFT JOIN public.calidad_evaluations AS cal ON po.id = cal.purchase_order_item_id
      LEFT JOIN public.compras_evaluations AS com ON po.id = com.purchase_order_item_id
      WHERE po.id = $1;
    `;
    const resultado = (await this.dataSource.query(query, [
      orderItemId,
    ])) as ComprasOrderEvaluationRow[];

    if (!resultado || resultado.length === 0) {
      throw new NotFoundException(
        `No se encontró ningún registro comercial con el ID: ${orderItemId}`,
      );
    }
    return resultado[0];
  }

  async update(
    id: string,
    updateComprasDto: UpdateComprasDto,
    usuarioNombre: string,
  ): Promise<ComprasEvaluation> {
    const evaluacion = await this.comprasRepository.findOne({ where: { id } });
    if (!evaluacion) {
      throw new NotFoundException(
        `La evaluación de compras con ID ${id} no existe.`,
      );
    }

    const evaluacionEditada = this.comprasRepository.merge(evaluacion, {
      ...updateComprasDto,
      evaluado_por: usuarioNombre,
    });

    const guardado = await this.comprasRepository.save(evaluacionEditada);

    if (guardado.producto_finalizado) {
      await this.rendimientosService.createFromOrderItemId(
        guardado.purchase_order_item_id,
      );
    }

    return guardado;
  }

  async findTableRecords(): Promise<ComprasEvaluation[]> {
    return await this.comprasRepository.find({
      order: { fecha_evaluacion: 'DESC' },
    });
  }
}
