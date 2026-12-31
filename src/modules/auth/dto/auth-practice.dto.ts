import { ApiProperty } from '@nestjs/swagger';

export class PkcePairDto {
  @ApiProperty({ example: 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk', description: 'Secret. Stays on the server (pre-auth record).' })
  codeVerifier: string;

  @ApiProperty({ example: 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM', description: 'Sent to /authorize.' })
  codeChallenge: string;

  @ApiProperty({ example: 'S256' })
  codeChallengeMethod: 'S256';
}

export class VerifyPkceDto {
  @ApiProperty({ example: 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk' })
  codeVerifier: string;

  @ApiProperty({ example: 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM' })
  codeChallenge: string;
}

export class VerifyPkceResultDto {
  @ApiProperty({ example: true, description: 'What the auth server decides at the token endpoint' })
  match: boolean;
}

export class ClientAssertionDto {
  @ApiProperty({ description: 'The signed JWT sent as client_assertion' })
  clientAssertion: string;

  @ApiProperty({ example: 'urn:ietf:params:oauth:client-assertion-type:jwt-bearer' })
  clientAssertionType: string;

  @ApiProperty({ example: { alg: 'RS384', kid: 'Xy...', typ: 'JWT' }, description: 'Decoded header (for learning)' })
  header: Record<string, unknown>;

  @ApiProperty({
    example: { iss: 'mesmerize-practice-client', sub: 'mesmerize-practice-client', aud: 'https://.../oauth2/v1/token', iat: 1798560000, exp: 1798560300, jti: 'uuid' },
    description: 'Decoded claims (for learning)',
  })
  payload: Record<string, unknown>;
}
