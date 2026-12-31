import { Controller, Get, Header } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';

/**
 * A tiny page standing in for the In-chart app (the real one is a React SPA in the athenaOne iframe).
 * Cookie only: no token, no patient id in the browser. POST/PATCH send X-CSRF-Token.
 */
@ApiExcludeController()
@Controller('app')
export class AppPageController {
  @Get()
  @Header('Content-Type', 'text/html; charset=utf-8')
  page(): string {
    return APP_HTML;
  }
}

const APP_HTML = `<!doctype html>
<html><head><meta charset="utf-8"><title>Mesmerize (practice in-chart app)</title>
<style>
 body{font:14px system-ui;margin:20px;max-width:820px}
 h1{font-size:18px} h3{margin:18px 0 6px}
 pre{background:#f4f4f4;padding:10px;border-radius:8px;overflow:auto;max-height:160px}
 table{border-collapse:collapse;width:100%} td{padding:6px;border-bottom:1px solid #eee}
 .tag{font-size:12px;padding:2px 8px;border-radius:10px;background:#eee}
 .free{background:#dfd}.this-encounter{background:#ddf}.busy{background:#fdd}
 #now{padding:10px;border-radius:8px;background:#eef}
 button{cursor:pointer}
</style></head><body>
<h1>Mesmerize – practice in-chart app</h1>
<p>Open the screen in another tab: <a href="/screen?serial=R9-TS-0331&secret=exam3-secret" target="_blank">Exam 3 screen</a> ·
<a href="/screen?serial=R9-TS-0332&secret=exam4-secret" target="_blank">Exam 4 screen</a></p>

<h3>Room</h3>
<table id="rooms"></table>

<h3>Library</h3>
<table id="library"></table>

<h3>Now playing</h3>
<div id="now">Nothing sent yet.</div>
<p><button id="end" disabled>End session</button></p>

<h3>Debug</h3>
<pre id="codes">codes…</pre>
<pre id="log"></pre>
<p><button id="logout">Log out (GET /logout)</button></p>

<script>
var csrf = null, room = null, active = null; // active = {id, version}
function log(x){ var el = document.getElementById('log'); el.textContent = (typeof x === 'string' ? x : JSON.stringify(x)) + '\\n' + el.textContent; }
async function api(method, url, body, extra){
  var h = Object.assign({ 'Content-Type': 'application/json' }, extra || {});
  if (method !== 'GET') h['X-CSRF-Token'] = csrf;
  var r = await fetch(url, { method: method, credentials: 'include', headers: h, body: body ? JSON.stringify(body) : undefined });
  var data = await r.json().catch(function(){ return {}; });
  if (!r.ok) { log(method + ' ' + url + ' -> ' + r.status + ' ' + (data.message || '')); throw data; }
  return data;
}

async function loadRooms(){
  var list = await api('GET', '/api/devices');
  if (!room) room = list[0] && list[0].serial;
  var t = document.getElementById('rooms'); t.innerHTML = '';
  list.forEach(function(d){
    var tr = document.createElement('tr');
    tr.innerHTML = '<td><label><input type="radio" name="room"> </label></td><td><span class="tag"></span></td>';
    var input = tr.querySelector('input'); input.checked = d.serial === room; input.onchange = function(){ room = d.serial; };
    tr.querySelector('label').append(d.room + ' (' + d.serial + ')');
    var tag = tr.querySelector('.tag'); tag.textContent = d.status; tag.classList.add(d.status);
    if (d.status === 'busy') input.disabled = true;
    if (d.status === 'this-encounter' && d.serial === room) active = { id: d.deviceSessionId, version: d.version };
    t.append(tr);
  });
}

async function loadLibrary(){
  var items = await api('GET', '/api/content');
  var t = document.getElementById('library');
  items.forEach(function(i){
    var tr = document.createElement('tr');
    tr.innerHTML = '<td></td><td><span class="tag"></span></td><td><button>Send</button></td>';
    tr.children[0].textContent = i.title; tr.querySelector('.tag').textContent = i.type;
    tr.querySelector('button').onclick = function(){ send(i.id); };
    t.append(tr);
  });
}

async function send(contentItemId){
  try {
    var s = active
      ? await api('PATCH', '/api/device-sessions/' + active.id, { action: 'show', contentItemId: contentItemId }, { 'If-Match': '"' + active.version + '"' })
      : await api('POST', '/api/device-sessions', { deviceSerial: room, contentItemId: contentItemId });
    active = { id: s.deviceSessionId, version: s.version };
    log('sent: version ' + s.version);
    show(s); loadRooms();
  } catch (e) { if (e && e.statusCode === 412) { active = null; await loadRooms(); } }
}

document.getElementById('end').onclick = async function(){
  if (!active) return;
  var s = await api('PATCH', '/api/device-sessions/' + active.id, { action: 'end' }, { 'If-Match': '"' + active.version + '"' });
  log('ended: version ' + s.version); active = null; show(s); loadRooms();
};

function show(s){
  var now = document.getElementById('now');
  document.getElementById('end').disabled = !(s && s.state === 'active');
  if (!s) { now.textContent = 'Nothing sent yet.'; return; }
  if (s.state === 'ended') { now.textContent = s.room + ': session ended (screen back to passive)'; return; }
  now.textContent = s.nowPlaying
    ? 'Now playing on ' + s.room + ': ' + s.nowPlaying + '  (v' + s.version + ', confirmed by screen)'
    : 'Sending to ' + s.room + ': ' + (s.content && s.content.title) + '  (v' + s.version + ', waiting for screen…)';
}

// refresh "Now playing" until the screen confirms (ack)
setInterval(async function(){
  if (!active) return;
  try { var s = await api('GET', '/api/device-sessions/' + active.id); active.version = s.version; show(s); } catch (e) {}
}, 1500);

document.getElementById('logout').onclick = async function(){ await fetch('/logout', { credentials: 'include' }); location.reload(); };

(async function(){
  try { var ctx = await api('GET', '/api/context'); csrf = ctx.csrfToken; }
  catch (e) { document.body.insertAdjacentHTML('afterbegin', '<p style="color:#c00">No session: launch from the SMART launcher first.</p>'); return; }
  await loadRooms(); await loadLibrary();
  api('GET', '/api/codes').then(function(c){ document.getElementById('codes').textContent = 'codes from the chart: ' + JSON.stringify(c.codes); }).catch(function(){});
})();
</script></body></html>`;
