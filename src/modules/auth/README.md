# auth

## Step 3 (done)
- `pkce.util.ts` (+ spec) — code_verifier, code_challenge (S256), verifyPkce, randomToken (state/nonce)
- `signing-key.service.ts` — loads keys/private.pem + public.pem (`npm run keys:generate`), exposes public JWK with kid (thumbprint)
- `client-assertion.service.ts` (+ spec) — signs the private_key_jwt: iss=sub=client_id, aud=token URL, iat, exp 5m, jti
- `jwks.controller.ts` — GET /.well-known/jwks.json (what the EHR reads to verify our signature)
- `auth-practice.controller.ts` — practice routes: /practice/auth/pkce, /pkce/verify, /client-assertion

## Step 4 (done)
- `auth.controller.ts` — GET /launch, GET /callback, GET /logout (sets/clears the cookie)
- `auth.service.ts` (+ spec) — startLaunch(): iss allow-list, discovery, state/nonce/PKCE, pre-auth, authorize URL; completeCallback(): take pre-auth by state, token exchange (code + verifier + client_assertion), id_token nonce, scopes, create session
- `smart-discovery.service.ts` — {iss}/.well-known/smart-configuration (cached 1h)
- `iss-allow-list.ts` (+ spec), `scopes.util.ts` (+ spec)
- `pre-auth.store.ts` (+ spec) — state -> {iss, launch, codeVerifier, nonce, tokenEndpoint}, 5 min, single use
- `session.store.ts` (+ spec) — cookie id -> session; token AES-256-GCM encrypted; expires with the token
- `session.guard.ts` + `current-session.decorator.ts` — cookie -> session, 401 "please relaunch", CSRF header on unsafe methods
