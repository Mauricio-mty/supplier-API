import { NotFoundException } from '@nestjs/common';
import { CalidadService } from './calidad.service';
import { UpdateCalidadDto } from './dto/update-calidad.dto';

describe('CalidadService.update', () => {
  const id = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
  const existing = {
    id: '11111111-2222-4333-8444-555555555555',
    purchase_order_item_id: id,
    cumple_norma: false,
    evaluado_por: 'integracion-externa',
  };

  const findOne = jest.fn();
  const merge = jest.fn();
  const create = jest.fn();
  const save = jest.fn();
  const query = jest.fn();
  const createFromOrderItemId = jest.fn();
  const service = new CalidadService(
    { findOne, merge, create, save } as never,
    { query } as never,
    { createFromOrderItemId } as never,
  );

  beforeEach(() => {
    findOne.mockReset();
    merge.mockReset();
    create.mockReset();
    save.mockReset();
    query.mockReset();
    createFromOrderItemId.mockReset();
    findOne.mockResolvedValue({ ...existing });
    merge.mockImplementation(
      (_target: unknown, source: Record<string, unknown>) => ({
        ...existing,
        ...source,
      }),
    );
    create.mockImplementation((value: unknown) => value);
    save.mockImplementation((value: unknown) => Promise.resolve(value));
    query.mockResolvedValue([{ id }]);
    createFromOrderItemId.mockResolvedValue(undefined);
  });

  it('busca la evaluación por id o por purchase_order_item_id', async () => {
    const dto: UpdateCalidadDto = {
      cumple_norma: true,
      evaluado_por: 'Ana Pérez',
    };

    await service.update(id, dto, 'Ana Pérez');

    expect(findOne).toHaveBeenCalledWith({
      where: [{ id }, { purchase_order_item_id: id }],
    });
  });

  it('guarda cumple_norma con el evaluador indicado sin fusionar evaluado_por del body', async () => {
    const dto: UpdateCalidadDto = {
      cumple_norma: true,
      evaluado_por: 'Otro nombre',
    };

    const result = await service.update(id, dto, 'Ana Pérez');

    expect(merge).toHaveBeenCalledWith(
      expect.objectContaining({ id: existing.id }),
      { cumple_norma: true, evaluado_por: 'Ana Pérez' },
    );
    expect(result.evaluado_por).toBe('Ana Pérez');
    expect(result.cumple_norma).toBe(true);
    expect(createFromOrderItemId).toHaveBeenCalledWith(id);
  });

  it('conserva evaluado_por cuando una integración actualiza sin enviarlo', async () => {
    const evaluacionExistente = {
      ...existing,
      evaluado_por: 'Evaluador anterior',
    };
    findOne.mockResolvedValue(evaluacionExistente);
    merge.mockImplementation(
      (_target: unknown, source: Record<string, unknown>) => ({
        ...evaluacionExistente,
        ...source,
      }),
    );

    const result = await service.update(id, { cumple_norma: true });

    expect(merge).toHaveBeenCalledWith(evaluacionExistente, {
      cumple_norma: true,
    });
    expect(result.evaluado_por).toBe('Evaluador anterior');
    expect(result.cumple_norma).toBe(true);
  });

  it('lanza NotFoundException cuando el ítem de la orden no existe', async () => {
    findOne.mockResolvedValue(null);
    query.mockResolvedValue([]);

    await expect(
      service.update(id, { cumple_norma: true }, 'Ana Pérez'),
    ).rejects.toThrow(NotFoundException);
    expect(query).toHaveBeenCalledWith(
      `SELECT id FROM public.purchase_order_items WHERE id = $1 LIMIT 1`,
      [id],
    );
    expect(save).not.toHaveBeenCalled();
  });

  it('crea la evaluación del ítem con los campos enviados y valores por defecto', async () => {
    findOne.mockResolvedValue(null);

    const result = await service.update(
      id,
      { cumple_norma: true, evaluado_por: 'Ana Pérez' },
      'Ana Pérez',
    );

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        purchase_order_item_id: id,
        cumple_norma: true,
        cumple_calidad: false,
        accion_tomada: '',
        revisado: false,
        evaluado_por: 'Ana Pérez',
        fecha_evaluacion: expect.any(Date),
      }),
    );
    expect(result.cumple_norma).toBe(true);
    expect(result.purchase_order_item_id).toBe(id);
    expect(createFromOrderItemId).toHaveBeenCalledWith(id);
  });

  it('usa integracion-externa solo al crear una evaluación sin evaluador', async () => {
    findOne.mockResolvedValue(null);

    await service.update(id, { cumple_norma: true });

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        purchase_order_item_id: id,
        evaluado_por: 'integracion-externa',
      }),
    );
  });

  it('guarda la evaluación aunque todavía no se pueda recalcular el rendimiento', async () => {
    createFromOrderItemId.mockRejectedValue(
      new NotFoundException('faltan evaluaciones'),
    );

    const result = await service.update(id, { cumple_norma: true }, 'Ana Pérez');

    expect(result.cumple_norma).toBe(true);
  });
});
