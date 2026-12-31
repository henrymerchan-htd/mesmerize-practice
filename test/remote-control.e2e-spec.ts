import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { WsAdapter } from '@nestjs/platform-ws';
import request from 'supertest';
import WebSocket from 'ws';
import { AppModule } from '../src/app.module.js';
import type { BffSession } from '../src/modules/auth/session.store.js';
import { DeviceSessionsService } from '../src/modules/sessions/device-sessions.service.js';

const SERIAL = 'R9-TS-0331';
const SECRET = 'exam3-secret';
const basic = 'Basic ' + Buffer.from(`${SERIAL}:${SECRET}`).toString('base64');

function nextMessage(ws: WebSocket): Promise<any> {
  return new Promise((resolve) => ws.once('message', (d) => resolve(JSON.parse(d.toString()))));
}

describe('Remote control (e2e): WebSocket doorbell + device API', () => {
  let app: INestApplication;
  let url: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useWebSocketAdapter(new WsAdapter(app));
    await app.listen(0);
    url = (await app.getUrl()).replace('[::1]', 'localhost');
  });
  afterAll(async () => app.close());

  it('device API needs device credentials', () =>
    request(app.getHttpServer()).get('/devices/me/session').expect(401));

  it('hello -> state; push -> doorbell (no content); screen fetches and acks', async () => {
    const ws = new WebSocket(url.replace(/^http/, 'ws') + '/devices/channel');
    await new Promise((r) => ws.once('open', r));

    ws.send(JSON.stringify({ event: 'hello', data: { serial: SERIAL, secret: SECRET } }));
    const first = await nextMessage(ws);
    expect(first).toMatchObject({ type: 'state', state: 'passive' });

    // a clinician pushes (service call stands in for the BFF route; the session guard is covered elsewhere)
    const sessions = app.get(DeviceSessionsService);
    const bff: BffSession = { id: 'bff-1', iss: 'https://ehr.test/fhir', patient: 'p-1', scopes: [], csrfToken: 'x', expiresAt: Date.now() + 60_000 };
    const doorbell = nextMessage(ws);
    const ds = sessions.push(bff, SERIAL, 'video-t2d-intro');

    const ring = await doorbell;
    expect(ring).toEqual({ type: 'doorbell', sessionId: ds.id, version: ds.version, state: 'session' });

    const state = await request(app.getHttpServer()).get('/devices/me/session').set('Authorization', basic).expect(200);
    expect(state.body).toMatchObject({ state: 'session', sessionId: ds.id, content: { id: 'video-t2d-intro', type: 'video' } });

    await request(app.getHttpServer())
      .post('/devices/me/session/ack')
      .set('Authorization', basic)
      .send({ sessionId: ds.id, version: ds.version })
      .expect(200, { acked: true });

    ws.close();
  });

  it('a wrong secret closes the socket', async () => {
    const ws = new WebSocket(url.replace(/^http/, 'ws') + '/devices/channel');
    await new Promise((r) => ws.once('open', r));
    const closed = new Promise<number>((r) => ws.once('close', (code) => r(code)));
    ws.send(JSON.stringify({ event: 'hello', data: { serial: SERIAL, secret: 'nope' } }));
    expect(await closed).toBe(4401);
  });
});
