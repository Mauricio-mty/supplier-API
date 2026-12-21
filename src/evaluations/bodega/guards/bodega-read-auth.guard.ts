import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthGuard } from '@nestjs/passport';
import { Request } from 'express';
import { timingSafeEqual } from 'crypto';
import { isObservable, lastValueFrom } from 'rxjs';
import { RolesGuard } from '../../../auth/guards/roles.guard';

@Injectable()
export class BodegaReadAuthGuard
  extends AuthGuard('jwt')
  implements CanActivate
{
  constructor(
    private readonly configService: ConfigService,
    private readonly rolesGuard: RolesGuard,
  ) {
    super();
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const providedApiKey = request.get('x-api-key');

    if (providedApiKey !== undefined) {
      const expectedApiKey = this.configService.get<string>(
        'BODEGA_READ_API_KEY',
      );

      if (!expectedApiKey || !this.keysMatch(providedApiKey, expectedApiKey)) {
        throw new UnauthorizedException('API key inválida');
      }

      return true;
    }

    const jwtResult = super.canActivate(context);
    const isAuthenticated = isObservable(jwtResult)
      ? await lastValueFrom(jwtResult)
      : await jwtResult;

    return isAuthenticated && this.rolesGuard.canActivate(context);
  }

  private keysMatch(providedApiKey: string, expectedApiKey: string): boolean {
    const provided = Buffer.from(providedApiKey, 'utf8');
    const expected = Buffer.from(expectedApiKey, 'utf8');

    return (
      provided.length === expected.length && timingSafeEqual(provided, expected)
    );
  }
}
