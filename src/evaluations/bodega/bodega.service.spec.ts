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
});
