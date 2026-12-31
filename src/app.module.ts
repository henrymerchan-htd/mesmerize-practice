import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { RequestLoggingInterceptor } from './common/interceptors/request-logging.interceptor.js';
import { appConfig, authConfig, devicesConfig, fhirConfig, sessionConfig } from './config/configuration.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { BffModule } from './modules/bff/bff.module.js';
import { SessionsModule } from './modules/sessions/sessions.module.js';
import { EhrGatewayModule } from './modules/ehr-gateway/ehr-gateway.module.js';
import { HealthModule } from './modules/health/health.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, load: [appConfig, fhirConfig, authConfig, sessionConfig, devicesConfig] }),
    HealthModule,
    EhrGatewayModule, // Step 2
    AuthModule, // Step 3: PKCE, client assertion, JWKS. Step 4: /launch, /callback, session
    BffModule, // Steps 4-5: /api/* for the In-chart app, /app and /screen practice pages
    SessionsModule, // Step 5: device sessions, device API, WebSocket doorbell
    // RecommendationsModule, // later: codes -> content
    // TelemetryModule,       // Step 7: events + evidence note
  ],
  providers: [{ provide: APP_INTERCEPTOR, useClass: RequestLoggingInterceptor }],
})
export class AppModule {}
