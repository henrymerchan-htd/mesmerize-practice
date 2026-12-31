import { Controller, Get, Header } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SigningKeyService } from './signing-key.service.js';

/**
 * Our public keys. Athena (or any EHR) fetches this URL, registered on our app,
 * to check the signature of our client_assertion. Real platform: published by the BFF.
 */
@ApiTags('auth')
@Controller('.well-known')
export class JwksController {
  constructor(private readonly keys: SigningKeyService) {}

  @Get('jwks.json')
  @Header('Cache-Control', 'public, max-age=300')
  @ApiOperation({ summary: 'JWKS: public signing keys (registered with the EHR)' })
  @ApiOkResponse({ schema: { example: { keys: [{ kty: 'RSA', n: '...', e: 'AQAB', kid: '...', alg: 'RS384', use: 'sig' }] } } })
  jwks() {
    return { keys: [this.keys.jwk] };
  }
}
