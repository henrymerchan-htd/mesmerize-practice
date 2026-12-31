import { CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor } from '@nestjs/common';
import type { Request, Response } from 'express';
import { Observable, tap } from 'rxjs';

/**
 * PHI-safe request log: method, route pattern, status and duration only.
 * Never logs bodies, query strings, headers or path values (they can carry patient IDs).
 */
@Injectable()
export class RequestLoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const started = Date.now();
    // route.path is the pattern ("/practice/patients/:patientId/codes"), not the real URL
    const route = (req.route as { path?: string } | undefined)?.path ?? 'unmatched';

    return next.handle().pipe(
      tap({
        next: () => this.log(req.method, route, http.getResponse<Response>().statusCode, started),
        error: (err: { status?: number }) => this.log(req.method, route, err?.status ?? 500, started),
      }),
    );
  }

  private log(method: string, route: string, status: number, started: number) {
    this.logger.log(`${method} ${route} ${status} ${Date.now() - started}ms`);
  }
}
