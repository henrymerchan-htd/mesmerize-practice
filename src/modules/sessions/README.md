# sessions (Step 5 — done)

Remote control as versioned desired state.
- `device-session.types.ts` — EncounterSession (only place with patient/encounter), DeviceSession, DeviceState, Doorbell
- `device-sessions.service.ts` (+ spec) — push (POST), change with If-Match (PATCH), listDevices (free / this-encounter / busy), stateForDevice, waitForChange (long-poll), ack
- `doorbell.bus.ts` — in-process pub/sub (Redis pub/sub in the real app)
- `device-channel.gateway.ts` — WebSocket /devices/channel: hello -> state; doorbell on every change
- `device-api.controller.ts` — GET /devices/me/session (?afterVersion long-poll), POST /devices/me/session/ack (device credential)
Clinician side lives in `bff/remote-control.controller.ts`; the practice screen is `/screen`.
