# mesmerize-practice

Practice NestJS project for the Mesmerize x athenahealth exam room integration.
Each study-plan step adds a feature module, organized like the real platform.
Reference notes: `~/Desktop/mesmerize-docs/`.

## Run
```bash
npm install
cp .env.example .env        # already done once
npm run start:dev           # http://localhost:3000
npm test                    # unit tests (Vitest)
npm run test:e2e            # e2e tests
```
NestJS 12, ESM: relative imports end in `.js`; tests use Vitest (`vi.fn()`).

## Structure
```
src/
  main.ts                       bootstrap
  app.module.ts                 root module: config + feature modules + global interceptor
  config/configuration.ts       typed config (registerAs): app, fhir
  common/                       shared, feature-agnostic pieces
    pipes/fhir-id.pipe.ts         validates FHIR ids in route params
    interceptors/request-logging  PHI-safe logs: method, route pattern, status, ms (no bodies, no IDs)
  modules/                      one folder per feature (block in the architecture)
    health/                       GET /health
    fhir/                         FhirClientService: read/search against a FHIR R4 server (+ minimal types)
    ehr-gateway/                  Step 2: allow-list filter -> codes, demographics, encounters, image refs
      phi-filter.ts                 pure functions, unit-tested
      dto/minimal-context.dto.ts    the ONLY shapes that leave the gateway
    auth/                         Step 3: PKCE, client assertion, JWKS. Step 4: /launch, /callback, pre-auth + session stores, guard
    bff/                          Steps 4-5: /api/* for the In-chart app (session only), remote control, /app + /screen pages
    recommendations/              later: codes -> content
    devices/                      Step 5: screen registry + device login (Basic serial:secret)
    content/                      Step 5: practice library (videos, articles, 3D)
    sessions/                     Step 5: device sessions (versions, If-Match), long-poll, WebSocket doorbell, device API
    telemetry/                    Step 7 (planned): events, queue, evidence note, idempotent write-back
test/app.e2e-spec.ts
```

## Step 2 — try it
Find a patient id on the sandbox:
```bash
curl -s "https://r4.smarthealthit.org/Patient?_count=5" -H "Accept: application/fhir+json" | jq '.entry[].resource.id'
```
Then call the gateway (practice routes):
```bash
PID=<id>
curl -s localhost:3000/practice/patients/$PID/codes | jq        # {patientId, codes:[{system, code}]}
curl -s localhost:3000/practice/patients/$PID/demographics | jq # {sex, ageBand}
curl -s localhost:3000/practice/patients/$PID/encounters | jq
curl -s localhost:3000/practice/patients/$PID/images | jq
```
Compare with the raw FHIR response to see what the filter drops.

> In the real platform the gateway has no public routes and the patient ID comes from the SMART launch, never from the URL. These routes exist only for practice.

## Rules this project follows
- Allow-list: build new objects with allowed fields only (see `phi-filter.ts`).
- Never log URLs, bodies or tokens. Log the route pattern and resource type only.
- Synthetic / sandbox data only. `.env` is git-ignored.

## Step 3 — try it
```bash
npm run keys:generate   # once: keys/private.pem + public.pem (git-ignored)
```
Swagger (http://localhost:3000/docs) -> "auth (practice)":
- GET /practice/auth/pkce — a new PKCE pair
- POST /practice/auth/pkce/verify — paste verifier + challenge -> {match}
- GET /practice/auth/client-assertion — signed JWT + decoded header/claims (paste the JWT into jwt.io)
- GET /.well-known/jwks.json — our public key

## Step 4 — try the full SMART launch
1. `npm run start:dev`
2. Open https://launch.smarthealthit.org
3. Launch type: **Provider EHR Launch**. Pick a patient (and a practitioner).
4. App's Launch URL: `http://localhost:3000/launch` -> **Launch**
5. You land on `/app` (practice in-chart page) showing `/api/context`, `/api/codes`, `/api/demographics`, loaded with the cookie only.

If the token exchange fails with the client assertion, set `SMART_CLIENT_AUTH=none` in `.env` (public client) and relaunch.
If your browser drops the cookie on localhost (some Safari versions), set `SESSION_COOKIE_SECURE=false`.

## Step 5 — try remote control
1. Do the Step 4 launch (you land on `/app`).
2. On `/app`, click **Exam 3 screen**: a fake wall screen opens in a new tab (`/screen?serial=R9-TS-0331&secret=exam3-secret`) showing "Passive mode".
3. Put the two tabs side by side. On `/app` pick **Exam 3**, then **Send** on a library item.
4. The screen tab shows it in about a second; `/app` changes to "Now playing on Exam 3 … confirmed by screen".
5. Send another item (PATCH + If-Match), then **End session**: the screen goes back to passive.
6. Try a second launch in a private window (another visit): Exam 3 shows **busy**.
7. Stop the server for a few seconds: the screen retries, then falls back to long-polling.

Screens are defined in `.env` (`DEVICES=serial:room:secret,...`).

## Next
- Step 6: Postgres model (move sessions from memory to tables, tenant_id, row-level security).
