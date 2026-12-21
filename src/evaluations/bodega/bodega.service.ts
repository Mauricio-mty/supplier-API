import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm'; // 💡 Importamos DataSource
import { BodegaEvaluation } from './entities/bodega-evaluation.entity';
import { CreateBodegaDto } from './dto/create-bodega.dto';
import { UpdateBodegaDto } from './dto/update-bodega.dto';
import { RendimientosService } from '../rendimiento/rendimiento.service'; // 💡 Importamos el servicio de rendimiento para usarlo en la creación de evaluaciones

// Fila devuelta por las consultas SQL nativas de evaluación de bodega.
type BodegaOrderEvaluationRow = {
  bodega_evaluation_id?: string | null;
  id?: string | null;
  numero_orden_compra: string;
  fecha_entrega_prevista: Date | null;
  codigo_producto: string;
  nombre_producto: string;
  categoria: string | null;
  nombre_proveedor: string;
  order_item_id: string;
  cantidad: number;
  cantidad_recibida: number | null;
  fecha_ingreso: Date | null;
  limpieza: boolean | null;
  equipo_proteccion: boolean | null;
  identificacion_producto_ok: boolean | null;
  libre_plagas: boolean | null;
  estado_completitud: string | null;
  tiene_fecha_vencimiento: boolean | null;
  embalaje_ok: boolean | null;
  ingreso_aprobado: boolean | null;
  revisado: boolean | null;
};

@Injectable()
export class BodegaService {
  constructor(
    @InjectRepository(BodegaEvaluation)
    private readonly bodegaRepository: Repository<BodegaEvaluation>,
    private readonly dataSource: DataSource, // 💡 Inyectamos el DataSource global
    private readonly rendimientosService: RendimientosService, // 💡 Inyectamos el servicio de rendimiento
  ) {}

  /**
   * Crea una evaluación de bodega.
   *
   * Registra quién la evaluó (`evaluado_por`) y persiste los campos recibidos.
   */

  async create(
    createBodegaDto: CreateBodegaDto,
    usuarioNombre: string,
  ): Promise<BodegaEvaluation> {
    const nuevaEvaluacion = this.bodegaRepository.create({
      ...createBodegaDto,
      evaluado_por: usuarioNombre,
      // La columna no tiene DEFAULT en la BD, se rellena aquí.
      fecha_ingreso: createBodegaDto.fecha_ingreso ?? new Date(),
    });
    return await this.bodegaRepository.save(nuevaEvaluacion);
  }

  async findAllOrdersAndEvaluations(
    categorias?: string,
    fechaInicio?: string,
    fechaFin?: string,
  ): Promise<BodegaOrderEvaluationRow[]> {
    const categoriasSeleccionadas = categorias
      ?.split(',')
      .map((categoria) => categoria.trim())
      .filter((categoria) => categoria.length > 0);
    const categoriasNormalizadas = categoriasSeleccionadas?.map((categoria) =>
      categoria.toLowerCase(),
    );
    const fechaInicioValidada =
      fechaInicio === undefined
        ? undefined
        : this.validateDateOnly(fechaInicio, 'fecha_inicio');
    const fechaFinValidada =
      fechaFin === undefined
        ? undefined
        : this.validateDateOnly(fechaFin, 'fecha_fin');

    if (
      fechaInicioValidada &&
      fechaFinValidada &&
      fechaInicioValidada > fechaFinValidada
    ) {
      throw new BadRequestException(
        'fecha_inicio no puede ser posterior a fecha_fin',
      );
    }

    const queryParameters: (string | string[])[] = [];
    const whereConditions: string[] = [];

    if (categoriasNormalizadas && categoriasNormalizadas.length > 0) {
      queryParameters.push(categoriasNormalizadas);
      whereConditions.push(
        `LOWER(BTRIM(cat.nombre)) = ANY($${queryParameters.length})`,
      );
    }

    if (fechaInicioValidada) {
      queryParameters.push(fechaInicioValidada);
      whereConditions.push(
        `p.fecha_entrega_prevista >= $${queryParameters.length}::date`,
      );
    }

    if (fechaFinValidada) {
      queryParameters.push(fechaFinValidada);
      whereConditions.push(
        `p.fecha_entrega_prevista < ($${queryParameters.length}::date + INTERVAL '1 day')`,
      );
    }

    const query = `
      SELECT 
        ev.id AS bodega_evaluation_id,
        p.numero_orden_compra,
        p.fecha_entrega_prevista,
        pro.codigo AS codigo_producto,
        pro.nombre AS nombre_producto,
        cat.nombre AS categoria,
        su.nombre AS nombre_proveedor,
        po.id AS order_item_id,
        po.cantidad::float8 AS cantidad,
        ev.cantidad_recibida::float8 AS cantidad_recibida,
        ev.fecha_ingreso,
        ev.limpieza,
        ev.equipo_proteccion,
        ev.identificacion_producto_ok,
        ev.libre_plagas,
        ev.estado_completitud,
        ev.tiene_fecha_vencimiento,
        ev.embalaje_ok,
        ev.ingreso_aprobado,
        ev.revisado
      FROM public.purchase_orders AS p
      INNER JOIN public.purchase_order_items AS po ON p.id = po.purchase_order_id
      INNER JOIN public.suppliers AS su ON p.supplier_id = su.id
      INNER JOIN public.products AS pro ON po.product_id = pro.id
      LEFT JOIN public.requisitions AS r ON r.id = p.requisition_id
      LEFT JOIN public.categories AS cat ON cat.id = r.category_id
      LEFT JOIN public.bodega_evaluations AS ev ON po.id = ev.purchase_order_item_id
      ${whereConditions.length ? `WHERE ${whereConditions.join('\n        AND ')}` : ''};
    `;

    const resultado = await this.dataSource.query<BodegaOrderEvaluationRow[]>(
      query,
      queryParameters,
    );

    // Retorna la lista completa (si está vacía, devolverá un arreglo [])
    return resultado;
  }

  private validateDateOnly(value: string, field: string): string {
    const date = new Date(`${value}T00:00:00.000Z`);

    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      Number.isNaN(date.getTime()) ||
      date.toISOString().slice(0, 10) !== value
    ) {
      throw new BadRequestException(`${field} debe tener formato YYYY-MM-DD`);
    }

    return value;
  }

  // 🔍 MÉTODO DE CONSULTA CON TU SQL NATIVO
  async findOneByOrderItem(
    orderItemId: string,
  ): Promise<BodegaOrderEvaluationRow> {
    const query = `
      SELECT 
          ev.id,
          p.numero_orden_compra,
          p.fecha_entrega_prevista,
          pro.codigo AS codigo_producto,
          pro.nombre AS nombre_producto,
          cat.nombre AS categoria,
          su.nombre AS nombre_proveedor,
          po.id AS order_item_id,
          po.cantidad::float8 AS cantidad,
          ev.cantidad_recibida::float8 AS cantidad_recibida,
          ev.fecha_ingreso,
          ev.limpieza,
          ev.equipo_proteccion,
          ev.identificacion_producto_ok,
          ev.libre_plagas,
          ev.estado_completitud,
          ev.tiene_fecha_vencimiento,
          ev.embalaje_ok,
          ev.ingreso_aprobado,
          ev.revisado
      FROM public.purchase_orders AS p
      INNER JOIN public.purchase_order_items AS po ON p.id = po.purchase_order_id
      INNER JOIN public.suppliers AS su ON p.supplier_id = su.id
      INNER JOIN public.products AS pro ON po.product_id = pro.id
      LEFT JOIN public.requisitions AS r ON r.id = p.requisition_id
      LEFT JOIN public.categories AS cat ON cat.id = r.category_id
      LEFT JOIN public.bodega_evaluations AS ev ON po.id = ev.purchase_order_item_id
      WHERE po.id = $1; -- 💡 Usamos $1 como parámetro seguro en PostgreSQL
    `;

    // Ejecutamos the query pasando el UUID in the arreglo de parámetros
    const resultado = await this.dataSource.query<BodegaOrderEvaluationRow[]>(
      query,
      [orderItemId],
    );

    // Si the query no retorna ninguna fila, significa que el order_item_id no existe in the system
    if (!resultado || resultado.length === 0) {
      throw new NotFoundException(
        `No se encontró ningún ítem de orden de compra con the ID: ${orderItemId}`,
      );
    }

    // Retornamos el primer (y único) resultado encontrado
    return resultado[0];
  }

  async update(
    id: string,
    updateBodegaDto: UpdateBodegaDto,
    usuarioNombre: string,
  ): Promise<BodegaEvaluation> {
    // 1. Buscamos si la evaluación existe
    const evaluacion = await this.bodegaRepository.findOne({ where: { id } });
    if (!evaluacion) {
      throw new NotFoundException(
        `La evaluación de bodega con ID ${id} no existe.`,
      );
    }

    // 2. Fusionamos los cambios y actualizamos quién editó por última vez
    const evaluacionEditada = this.bodegaRepository.merge(evaluacion, {
      ...updateBodegaDto,
      evaluado_por: usuarioNombre, // Queda registrado quién hizo la última modificación
    });

    // 3. Guardamos en la base de datos
    const evaluacionGuardada =
      await this.bodegaRepository.save(evaluacionEditada);

    // 🚀 4. Disparamos el recálculo del rendimiento para este ítem
    // Esto actualizará automáticamente el score del proveedor
    await this.rendimientosService.createFromOrderItemId(
      evaluacionGuardada.purchase_order_item_id,
    );

    // 5. Retornamos la evaluación guardada
    return evaluacionGuardada;
  }

  async findTableRecords(): Promise<BodegaEvaluation[]> {
    return await this.bodegaRepository.find({
      order: { fecha_ingreso: 'DESC' }, // Ordenado desde la más reciente
    });
  }
}
