import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RolesGuard } from '../../../auth/guards/roles.guard';
import { BodegaReadAuthGuard } from './bodega-read-auth.guard';

describe('BodegaReadAuthGuard', () => {
  const createGuard = (configuredKey?: string) => {
    const configService = {
      get: jest.fn().mockReturnValue(configuredKey),
    } as unknown as ConfigService;
    const rolesCanActivate = jest.fn().mockReturnValue(true);
    const rolesGuard = {
      canActivate: rolesCanActivate,
    } as unknown as RolesGuard;
    const guard = new BodegaReadAuthGuard(configService, rolesGuard);

    return { guard, rolesCanActivate };
  };

  const createContext = (apiKey: string): ExecutionContext =>
    ({
      switchToHttp: () => ({
        getRequest: () => ({
          get: (header: string) =>
            header === 'x-api-key' ? apiKey : undefined,
        }),
      }),
    }) as unknown as ExecutionContext;

  it('accepts a configured API key without invoking the JWT role guard', async () => {
    const { guard, rolesCanActivate } = createGuard('external-read-key');

    await expect(
      guard.canActivate(createContext('external-read-key')),
    ).resolves.toBe(true);
    expect(rolesCanActivate).not.toHaveBeenCalled();
  });

  it('rejects an invalid API key', async () => {
    const { guard } = createGuard('external-read-key');

    await expect(
      guard.canActivate(createContext('wrong-key')),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects API-key access when no key is configured', async () => {
    const { guard } = createGuard();

    await expect(
      guard.canActivate(createContext('external-read-key')),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
