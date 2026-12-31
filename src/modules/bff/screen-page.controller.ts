import { Controller, Get, Header } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';

/**
 * A fake wall screen (stands in for the Touchscreen App inside TelemetryTV).
 * Open http://localhost:3000/screen?serial=R9-TS-0331&secret=exam3-secret in another tab or browser.
 * It shows "passive mode" until a push arrives, then plays the content and acks the version.
 */
@ApiExcludeController()
@Controller('screen')
export class ScreenPageController {
  @Get()
  @Header('Content-Type', 'text/html; charset=utf-8')
  page(): string {
    return SCREEN_HTML;
  }
}

const SCREEN_HTML = `<!doctype html>
<html><head><meta charset="utf-8"><title>Exam room screen (practice)</title>
<style>
 body{margin:0;font:16px system-ui;background:#111;color:#eee;height:100vh;display:flex;flex-direction:column}
 header{padding:8px 14px;background:#222;font-size:13px;display:flex;gap:16px;align-items:center}
 .dot{width:10px;height:10px;border-radius:50%;display:inline-block;background:#888;margin-right:6px}
 main{flex:1;display:flex;align-items:center;justify-content:center;padding:24px;text-align:center}
 video{max-width:90%;max-height:75vh;border-radius:12px}
 .card{max-width:640px;background:#1d1d1d;border-radius:16px;padding:28px;line-height:1.5}
 .passive{opacity:.8;font-size:28px}
 small{color:#999}
</style></head><body>
<header><span><span id="dot" class="dot"></span><span id="conn">connecting…</span></span>
<span id="who"></span><span id="ver"></span></header>
<main id="main"><div class="passive">Passive mode<br><small>(the normal TelemetryTV playlist would play here)</small></div></main>
<script>
var q = new URLSearchParams(location.search);
var serial = q.get('serial') || 'R9-TS-0331';
var secret = q.get('secret') || 'exam3-secret';
var auth = 'Basic ' + btoa(serial + ':' + secret);
var current = { version: -1, sessionId: null };
var wsFailures = 0, polling = false;
document.getElementById('who').textContent = 'screen ' + serial;

function status(text, color){ document.getElementById('conn').textContent = text; document.getElementById('dot').style.background = color; }

// 1) Doorbell over WebSocket: carries only {sessionId, version, state}
function connect(){
  var ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/devices/channel');
  ws.onopen = function(){ wsFailures = 0; status('WebSocket connected', '#3c3'); ws.send(JSON.stringify({ event: 'hello', data: { serial: serial, secret: secret } })); };
  ws.onmessage = function(e){ var m = JSON.parse(e.data); if (m.version !== current.version) fetchState(); };
  ws.onclose = function(){
    wsFailures++;
    status('WebSocket closed, retrying…', '#c93');
    if (wsFailures >= 3) return longPoll();          // 3) fallback when sockets are blocked
    setTimeout(connect, Math.min(1000 * Math.pow(2, wsFailures), 10000));
  };
}

// 2) Notify, then fetch: content always comes from the authorized REST call
async function fetchState(){
  var r = await fetch('/devices/me/session', { headers: { Authorization: auth } });
  if (!r.ok) { status('device login failed (' + r.status + ')', '#c33'); return; }
  apply(await r.json());
}

async function longPoll(){
  if (polling) return; polling = true;
  status('long-polling (WebSocket unavailable)', '#39c');
  while (true) {
    try {
      var r = await fetch('/devices/me/session?afterVersion=' + Math.max(current.version, 0), { headers: { Authorization: auth } });
      if (r.ok) apply(await r.json()); else await new Promise(function(res){ setTimeout(res, 3000); });
    } catch (e) { await new Promise(function(res){ setTimeout(res, 3000); }); }
  }
}

function apply(s){
  if (s.version === current.version) return;
  current = s;
  document.getElementById('ver').textContent = 'version ' + s.version;
  var main = document.getElementById('main');
  if (s.state !== 'session' || !s.content) {
    main.innerHTML = '<div class="passive">Passive mode<br><small>(the normal TelemetryTV playlist would play here)</small></div>';
    return;
  }
  var c = s.content;
  if (c.type === 'video') main.innerHTML = '<div><h2></h2><video controls autoplay muted playsinline></video></div>';
  else if (c.type === 'model3d') main.innerHTML = '<div class="card"><h2></h2><p>3D model would load here in the BioDigital viewer.</p><small class="u"></small></div>';
  else main.innerHTML = '<div class="card"><h2></h2><p class="b"></p></div>';
  main.querySelector('h2').textContent = c.title;
  if (c.type === 'video') main.querySelector('video').src = c.url;
  if (c.type === 'model3d') main.querySelector('.u').textContent = c.url || '';
  if (c.type === 'article') main.querySelector('.b').textContent = c.body || '';
  // 4) tell the backend this version is on screen ("Now playing on Exam 3")
  fetch('/devices/me/session/ack', { method: 'POST', headers: { Authorization: auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ sessionId: s.sessionId, version: s.version }) });
}

connect();
fetchState();
</script></body></html>`;
