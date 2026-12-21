import { BadRequestException } from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { BodegaEvaluation } from './entities/bodega-evaluation.entity';
import { BodegaService } from './bodega.service';
import { RendimientosService } from '../rendimiento/rendimiento.service';

describe('BodegaService', () => {
  it('matches categories regardless of case or surrounding spaces', async () => {
    const query = jest.fn().mockResolvedValue([]);
    const dataSource = { query } as unknown as DataSource;
    const service = new BodegaService(
      {} as Repository<BodegaEvaluation>,
      dataSource,
      {} as RendimientosService,
    );

    await service.findAllOrdersAndEvaluations(
      'Materia Prima, Material de Empaque',
    );

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('LOWER(BTRIM(cat.nombre)) = ANY($1)'),
      [['materia prima', 'material de empaque']],
    );
  });

  it('does not restrict dates when no date filters are provided', async () => {
    const query = jest.fn().mockResolvedValue([]);
    const service = new BodegaService(
      {} as Repository<BodegaEvaluation>,
      { query } as unknown as DataSource,
      {} as RendimientosService,
    );

    await service.findAllOrdersAndEvaluations();

    expect(query).toHaveBeenCalledWith(
      expect.not.stringContaining('WHERE'),
      [],
    );
  });

  it('supports an inclusive custom date range', async () => {
    const query = jest.fn().mockResolvedValue([]);
    const service = new BodegaService(
      {} as Repository<BodegaEvaluation>,
      { query } as unknown as DataSource,
      {} as RendimientosService,
    );

    await service.findAllOrdersAndEvaluations(
      undefined,
      '2026-12-14',
      '2026-12-20',
    );

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('p.fecha_entrega_prevista >= $1::date'),
      ['2026-12-14', '2026-12-20'],
    );
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining(
        'p.fecha_entrega_prevista < ($2::date + INTERVAL',
      ),
      ['2026-12-14', '2026-12-20'],
    );
  });

  it('rejects invalid date ranges', async () => {
    const query = jest.fn().mockResolvedValue([]);
    const service = new BodegaService(
      {} as Repository<BodegaEvaluation>,
      { query } as unknown as DataSource,
      {} as RendimientosService,
    );

    await expect(
      service.findAllOrdersAndEvaluations(
        undefined,
        '2026-12-21',
        '2026-12-20',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(query).not.toHaveBeenCalled();
  });
});
