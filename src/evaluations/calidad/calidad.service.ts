import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { CalidadEvaluation } from './entities/calidad-evaluation.entity';
import { CreateCalidadDto } from './dto/create-calidad.dto';
import { UpdateCalidadDto } from './dto/update-calidad.dto';
import { RendimientosService } from '../rendimiento/rendimiento.service';

// Fila devuelta por las consultas SQL nativas de evaluación de calidad.
type CalidadOrderEvaluationRow = {
  calidad_evaluation_id?: string | null;
  numero_orden_compra: string;
  categoria?: string | null;
  fecha_entrega_prevista: Date | null;
  codigo_producto: string;
  nombre_producto: string;
  nombre_proveedor?: string;
  order_item_id: string;
  cantidad: number;
  bodega_completitud?: string | null;
  bodega_ingreso_aprobado?: boolean | null;
  cumple_calidad: boolean | null;
  cumple_norma: boolean | null;
  accion_tomada?: string | null;
  fecha_evaluacion: Date | null;
  calidad_revisado?: boolean | null;
  revisado?: boolean | null;
  evaluado_por?: string | null;
  comentarios?: string | null;
};

@Injectable()
export class CalidadService {
  constructor(
    @InjectRepository(CalidadEvaluation)
    private readonly calidadRepository: Repository<CalidadEvaluation>,
    private readonly dataSource: DataSource,
    private readonly rendimientosService: RendimientosService,
  ) {}

  /**
   * 💾 CARGA DE DATOS: guardar dictamen de calidad.
   *
   * Persiste la evaluación en `calidad_evaluations` y registra `evaluado_por`.
   */

  async create(
    createCalidadDto: CreateCalidadDto,
    usuarioNombre: string,
  ): Promise<CalidadEvaluation> {
    const nuevaEvaluacion = this.calidadRepository.create({
      ...createCalidadDto,
      evaluado_por: usuarioNombre, // 💡 Inyectado automáticamente desde el JWT
      // La columna no tiene DEFAULT en la BD, se rellena aquí.
      fecha_evaluacion: createCalidadDto.fecha_evaluacion ?? new Date(),
    });
    return await this.calidadRepository.save(nuevaEvaluacion);
  }

  // 🔍 CONSULTA GENERAL: Listar todo el historial para el panel de Calidad
  async findAll(): Promise<CalidadOrderEvaluationRow[]> {
    const query = `
      SELECT 
      cal.id AS calidad_evaluation_id,
          p.numero_orden_compra,
          cat.nombre AS categoria,
          p.fecha_entrega_prevista,
          pro.codigo AS codigo_producto,
          pro.nombre AS nombre_producto,
          su.nombre AS nombre_proveedor,
          po.id AS order_item_id,
          po.cantidad::float8 AS cantidad,
          ev.estado_completitud AS bodega_completitud,
          ev.ingreso_aprobado AS bodega_ingreso_aprobado,
          cal.cumple_calidad,
          cal.cumple_norma,
          cal.accion_tomada,
          cal.fecha_evaluacion,
          cal.revisado AS calidad_revisado
      FROM public.purchase_orders AS p
      INNER JOIN public.requisitions AS r ON p.requisition_id=r.id
	  INNER JOIN public.categories AS cat ON r.category_id=cat.id
      INNER JOIN public.purchase_order_items AS po ON p.id = po.purchase_order_id
      INNER JOIN public.suppliers AS su ON p.supplier_id = su.id
      INNER JOIN public.products AS pro ON po.product_id = pro.id
      LEFT JOIN public.bodega_evaluations AS ev ON po.id = ev.purchase_order_item_id
      LEFT JOIN public.calidad_evaluations AS cal ON po.id = cal.purchase_order_item_id;
    `;
    return (await this.dataSource.query(
      query,
    )) as CalidadOrderEvaluationRow[];
  }

  // 🔍 CONSULTA INDIVIDUAL: Buscar los detalles de un solo ítem seleccionado
  async findOneByOrderItem(
    orderItemId: string,
  ): Promise<CalidadOrderEvaluationRow> {
    const query = `
     
      select
      ev.id as calidad_evaluation_id,
      p.numero_orden_compra,
      p.fecha_entrega_prevista,
      pro.codigo as codigo_producto,
      pro.nombre as nombre_producto,
      po.id as order_item_id,
      po.cantidad::float8 as cantidad,
      ev.fecha_evaluacion,
      ev.cumple_calidad,
      ev.cumple_norma,
      ev.accion_tomada,
      ev.revisado,
      ev.evaluado_por,
      ev.comentarios
      from public.purchase_orders as p
      Inner join public.purchase_order_items as po ON p.id=po.purchase_order_id
      Inner join  public.suppliers as su on p.supplier_id=su.id
      inner join public.products as pro on po.product_id=pro.id
      LEFT JOIN public.calidad_evaluations as ev on po.id=ev.purchase_order_item_id
      WHERE po.id = $1;
    `;
    const resultado = (await this.dataSource.query(query, [
      orderItemId,
    ])) as CalidadOrderEvaluationRow[];

    if (!resultado || resultado.length === 0) {
      throw new NotFoundException(
        `No se encontró ningún ítem de orden con el ID: ${orderItemId}`,
      );
    }
    return resultado[0];
  }

  async update(
    id: string,
    updateCalidadDto: UpdateCalidadDto,
    usuarioNombre?: string,
  ): Promise<CalidadEvaluation> {
    // 1. Buscamos si la evaluación existe. Se acepta tanto el id de
    // calidad_evaluations como el purchase_order_item_id de la orden, que es el
    // identificador con el que las apps externas relacionan el certificado.
    const evaluacion = await this.calidadRepository.findOne({
      where: [{ id }, { purchase_order_item_id: id }],
    });

    // evaluado_por se toma del parámetro (JWT o body de integración), no del DTO.
    const cambios = { ...updateCalidadDto };
    delete cambios.evaluado_por;
    const evaluadoPor = usuarioNombre?.trim();

    const evaluacionEditada = evaluacion
      ? this.calidadRepository.merge(evaluacion, {
          ...cambios,
          ...(evaluadoPor ? { evaluado_por: evaluadoPor } : {}),
        })
      : await this.createForOrderItem(
          id,
          cambios,
          evaluadoPor || 'integracion-externa',
        );

    const guardado = await this.calidadRepository.save(evaluacionEditada);

    // El recálculo necesita bodega y compras. Si aún no existen, la evaluación
    // de calidad queda guardada y el score se calcula cuando esas filas lleguen.
    try {
      await this.rendimientosService.createFromOrderItemId(
        guardado.purchase_order_item_id,
      );
    } catch (error) {
      if (!(error instanceof NotFoundException)) {
        throw error;
      }
    }

    return guardado;
  }

  /**
   * Crea la evaluación vinculada al ítem de la orden. El `:id` del PATCH es el
   * purchase_order_item_id. Si ese ítem no existe, no hay nada que relacionar.
   */
  private async createForOrderItem(
    orderItemId: string,
    cambios: Omit<UpdateCalidadDto, 'evaluado_por'>,
    usuarioNombre: string,
  ): Promise<CalidadEvaluation> {
    const items = (await this.dataSource.query(
      `SELECT id FROM public.purchase_order_items WHERE id = $1 LIMIT 1`,
      [orderItemId],
    )) as Array<{ id: string }>;

    if (!items?.length) {
      throw new NotFoundException(
        `No se encontró el ítem de orden de compra con ID ${orderItemId}`,
      );
    }

    return this.calidadRepository.create({
      ...cambios,
      purchase_order_item_id: orderItemId,
      cumple_calidad: cambios.cumple_calidad ?? false,
      cumple_norma: cambios.cumple_norma ?? false,
      accion_tomada: cambios.accion_tomada ?? '',
      revisado: cambios.revisado ?? false,
      fecha_evaluacion: cambios.fecha_evaluacion ?? new Date(),
      evaluado_por: usuarioNombre,
    });
  }

  async findTableRecord(): Promise<CalidadEvaluation[]> {
    return await this.calidadRepository.find({
      order: { fecha_evaluacion: 'DESC' },
    });
  }
}
