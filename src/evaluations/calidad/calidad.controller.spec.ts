// @nestjs/mapped-types se publica como ESM; en Jest con CommonJS se sustituye
// por un PartialType mínimo para poder cargar el controlador y su DTO.
jest.mock('@nestjs/mapped-types', () => ({
  PartialType: () => class {},
}));

import { CalidadController } from './calidad.controller';
import { CalidadService } from './calidad.service';
import { UpdateCalidadDto } from './dto/update-calidad.dto';

describe('CalidadController.update', () => {
  const update = jest.fn();
  const controller = new CalidadController({
    update,
  } as unknown as CalidadService);
  const id = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

  beforeEach(() => update.mockReset());

  it('usa el nombre del JWT por encima del body', async () => {
    const dto: UpdateCalidadDto = {
      cumple_norma: true,
      evaluado_por: 'Nombre del body',
    };

    await controller.update(id, dto, { user: { nombre: 'Nombre del token' } });

    expect(update).toHaveBeenCalledWith(id, dto, 'Nombre del token');
  });

  it('respeta evaluado_por del body cuando entra con API key', async () => {
    const dto: UpdateCalidadDto = {
      cumple_norma: true,
      evaluado_por: 'Ana Pérez',
    };

    await controller.update(id, dto, {});

    expect(update).toHaveBeenCalledWith(id, dto, 'Ana Pérez');
  });

  it('no envía evaluado_por si la integración no lo incluye', async () => {
    const dto: UpdateCalidadDto = { cumple_norma: true };

    await controller.update(id, dto, {});

    expect(update).toHaveBeenCalledWith(id, dto, undefined);
  });
});
