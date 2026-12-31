import { Module } from '@nestjs/common';
import { AuthPracticeController } from './auth-practice.controller.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { ClientAssertionService } from './client-assertion.service.js';
import { JwksController } from './jwks.controller.js';
import { PreAuthStore } from './pre-auth.store.js';
import { SessionGuard } from './session.guard.js';
import { SessionStore } from './session.store.js';
import { SigningKeyService } from './signing-key.service.js';
import { SmartDiscoveryService } from './smart-discovery.service.js';

@Module({
  controllers: [AuthController, JwksController, AuthPracticeController],
  providers: [
    SigningKeyService,
    ClientAssertionService,
    SmartDiscoveryService,
    PreAuthStore,
    SessionStore,
    AuthService,
    SessionGuard,
  ],
  exports: [SessionStore, SessionGuard, ClientAssertionService, SigningKeyService],
})
export class AuthModule {}
