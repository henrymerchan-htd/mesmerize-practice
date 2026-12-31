import { BadRequestException, Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiBadRequestResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { decodeJwt, decodeProtectedHeader } from 'jose';
import { CLIENT_ASSERTION_TYPE, ClientAssertionService } from './client-assertion.service.js';
import { ClientAssertionDto, PkcePairDto, VerifyPkceDto, VerifyPkceResultDto } from './dto/auth-practice.dto.js';
import { createPkcePair, verifyPkce } from './pkce.util.js';

/**
 * PRACTICE ONLY. A real BFF never returns a code_verifier or a client_assertion to a browser.
 * These routes let you see each piece of Step 3 in Swagger.
 */
@ApiTags('auth (practice)')
@Controller('practice/auth')
export class AuthPracticeController {
  constructor(private readonly assertions: ClientAssertionService) {}

  @Get('pkce')
  @ApiOperation({ summary: 'Make a PKCE pair (what the BFF does before redirecting to /authorize)' })
  @ApiOkResponse({ type: PkcePairDto })
  pkce(): PkcePairDto {
    return createPkcePair();
  }

  @Post('pkce/verify')
  @HttpCode(200)
  @ApiOperation({ summary: "Check a verifier against a challenge (what Athena does at /token)" })
  @ApiOkResponse({ type: VerifyPkceResultDto })
  @ApiBadRequestResponse({ description: 'Missing fields' })
  verify(@Body() body: VerifyPkceDto): VerifyPkceResultDto {
    if (typeof body?.codeVerifier !== 'string' || typeof body?.codeChallenge !== 'string') {
      throw new BadRequestException('codeVerifier and codeChallenge are required strings');
    }
    return { match: verifyPkce(body.codeVerifier, body.codeChallenge) };
  }

  @Get('client-assertion')
  @ApiOperation({ summary: 'Sign a client_assertion JWT (private_key_jwt) and show it decoded' })
  @ApiOkResponse({ type: ClientAssertionDto })
  async clientAssertion(): Promise<ClientAssertionDto> {
    const clientAssertion = await this.assertions.create();
    return {
      clientAssertion,
      clientAssertionType: CLIENT_ASSERTION_TYPE,
      header: decodeProtectedHeader(clientAssertion) as Record<string, unknown>,
      payload: decodeJwt(clientAssertion) as Record<string, unknown>,
    };
  }
}
