import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import { WsAdapter } from '@nestjs/platform-ws';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.use(cookieParser()); // req.cookies (the BFF session cookie)
  app.useWebSocketAdapter(new WsAdapter(app)); // plain WebSockets (what a TTV overlay / Touchscreen App can open)

  // Swagger UI at /docs, raw OpenAPI JSON at /docs-json (local practice only)
  const swaggerConfig = new DocumentBuilder()
    .setTitle('mesmerize-practice')
    .setDescription('Practice API for the Mesmerize x athenahealth integration. Sandbox data only.')
    .setVersion('0.1.0')
    .addCookieAuth('mz_session')
    .addBasicAuth()
    .build();
  SwaggerModule.setup('docs', app, () => SwaggerModule.createDocument(app, swaggerConfig));

  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port);
  const logger = new Logger('Bootstrap');
  logger.log(`Listening on http://localhost:${port}`);
  logger.log(`Swagger UI:   http://localhost:${port}/docs`);
  logger.log(`SMART launch: https://launch.smarthealthit.org  (launch URL http://localhost:${port}/launch)`);
  logger.log(`Fake screen:  http://localhost:${port}/screen?serial=R9-TS-0331&secret=exam3-secret`);
}
await bootstrap();
