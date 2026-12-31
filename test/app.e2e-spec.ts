import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { WsAdapter } from '@nestjs/platform-ws';
import { AppModule } from '../src/app.module.js';

describe('App (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.use((await import('cookie-parser')).default());
    app.useWebSocketAdapter(new WsAdapter(app));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /health', () => request(app.getHttpServer()).get('/health').expect(200).expect({ status: 'ok' }));

  it('GET /api/codes without a session -> 401 (please relaunch)', () =>
    request(app.getHttpServer()).get('/api/codes').expect(401));

  it('GET /launch with an iss that is not allowed -> 400', () =>
    request(app.getHttpServer()).get('/launch').query({ iss: 'https://evil.test/fhir', launch: 'x' }).expect(400));

  it('GET /callback with an unknown state -> 400', () =>
    request(app.getHttpServer()).get('/callback').query({ code: 'c', state: 'never-issued' }).expect(400));

  it('rejects an unsafe patient id', () =>
    request(app.getHttpServer()).get('/practice/patients/bad%3Fid/codes').expect(400));
});
