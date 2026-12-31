import { BadGatewayException, Inject, Injectable, Logger, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { fhirConfig, type FhirConfig } from '../../config/configuration.js';
import type { Bundle, FhirContext, Resource } from './types/fhir.types.js';

/**
 * Thin HTTP client for a FHIR R4 server.
 * In production only the EHR gateway uses this, with the clinician's Bearer token from the BFF session.
 */
@Injectable()
export class FhirClientService {
  private readonly logger = new Logger(FhirClientService.name);

  constructor(@Inject(fhirConfig.KEY) private readonly config: FhirConfig) {}

  /**
   * GET [base]/[type]/[id]
   * ctx = where/how to call (from the BFF session). Without ctx: FHIR_BASE_URL, no token (Step 2 practice routes).
   */
  read<T extends Resource>(type: string, id: string, ctx?: FhirContext): Promise<T> {
    return this.get<T>(`${type}/${encodeURIComponent(id)}`, ctx);
  }

  /** GET [base]/[type]?params  -> Bundle */
  search<T extends Resource>(type: string, params: Record<string, string>, ctx?: FhirContext): Promise<Bundle<T>> {
    const qs = new URLSearchParams(params).toString();
    return this.get<Bundle<T>>(`${type}?${qs}`, ctx);
  }

  private async get<T>(path: string, ctx?: FhirContext): Promise<T> {
    const baseUrl = (ctx?.baseUrl ?? this.config.baseUrl).replace(/\/$/, '');
    const url = `${baseUrl}/${path}`;
    const headers: Record<string, string> = { Accept: 'application/fhir+json' };
    if (ctx?.accessToken) headers.Authorization = `Bearer ${ctx.accessToken}`; // the doctor's token (never logged)
    let res: globalThis.Response;
    try {
      res = await fetch(url, {
        headers,
        signal: AbortSignal.timeout(this.config.timeoutMs),
      });
    } catch {
      // Log the resource type only, never the URL (it contains patient IDs)
      this.logger.warn(`FHIR request failed: ${path.split(/[/?]/)[0]}`);
      throw new BadGatewayException('FHIR server unreachable');
    }

    if (res.status === 401 || res.status === 403) throw new UnauthorizedException('FHIR access denied: please relaunch from the chart');
    if (res.status === 404) throw new NotFoundException('FHIR resource not found');
    if (!res.ok) {
      this.logger.warn(`FHIR ${res.status} on ${path.split(/[/?]/)[0]}`);
      throw new BadGatewayException(`FHIR server returned ${res.status}`);
    }
    return (await res.json()) as T;
  }
}
