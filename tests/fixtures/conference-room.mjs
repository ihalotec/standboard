import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';

const roster = [
  { id: 'ayu', label: 'Ayu', role: 'host' },
  { id: 'bima', label: 'Bima', role: 'participant' },
  { id: 'citra', label: 'Citra', role: 'participant' },
];
const page = `<!doctype html><html lang="en"><meta charset="utf-8">
<title>Synthetic Standboard conference fixture</title>
<h1>Synthetic conference (no media)</h1>
<label>Fixture invitation <input id="invite" type="password" autocomplete="off"></label>
<button id="join">Join fixture</button>
<main hidden id="room">
  <output id="status"></output>
  <label><input id="listen" type="checkbox">Allow moderator processing</label>
  <label><input id="transcribe" type="checkbox">Allow transcript</label>
  <label>Sample <input id="sample" maxlength="120"></label>
  <button id="send">Send sample</button>
  <button id="next">Next speaker</button>
  <button id="offline">Simulate moderator disconnect</button>
  <button id="leave">Leave fixture</button>
  <p id="members"></p><p id="turn"></p><p id="moderator"></p>
  <ol id="responses" aria-label="Moderator responses"></ol>
  <ol id="transcript" aria-label="Transcript"></ol>
</main>
<p role="alert" id="error"></p>
<script type="module" src="/fixture.mjs"></script></html>`;
const client = `
const byId = id => document.getElementById(id);
let ticket, interval, revision = -1, busy = 0;
function setJoined(value) {
  byId('room').hidden = !value;
  byId('invite').disabled = value;
  byId('join').disabled = value;
}
function fillList(id, rows) {
  byId(id).replaceChildren(...rows.map(text => {
    const row = document.createElement('li'); row.textContent = text; return row;
  }));
}
async function exchange(action, data = {}) {
  const sentTicket = ticket;
  const response = await fetch('/fixture/event', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + sentTicket },
    body: JSON.stringify({ action, ...data }),
  });
  if (!response.ok) throw Error('Fixture request denied');
  return response.json();
}
function draw(view) {
  if (view.revision < revision) return;
  revision = view.revision;
  byId('status').textContent = 'Joined as ' + view.self.label;
  byId('members').textContent = 'Participants: ' + view.members.join(', ');
  byId('turn').textContent = 'Current speaker: ' + (view.speaker ?? 'none');
  byId('moderator').textContent = view.moderator.online ? 'Moderator online (1)' : 'Moderator offline (0)';
  byId('next').disabled = view.self.role !== 'host';
  byId('offline').disabled = view.self.role !== 'host' || !view.moderator.online;
  byId('listen').checked = view.self.consent.moderator;
  byId('transcribe').checked = view.self.consent.transcript;
  fillList('transcript', view.transcript.map(row => row.label + ': ' + row.text));
  fillList('responses', view.moderator.outputs.map(row => 'Moderator → ' + row.label));
}
async function update(action, data) {
  if (!ticket) return;
  busy++;
  const current = ticket;
  try { const view = await exchange(action, data); if (ticket === current) draw(view); }
  catch { byId('error').textContent = 'Fixture request denied'; }
  finally { busy--; }
}
byId('join').onclick = async () => {
  if (ticket) return;
  ticket = byId('invite').value;
  byId('error').textContent = '';
  try {
    draw(await exchange('join'));
    setJoined(true);
    interval = setInterval(() => {
      const before = ticket;
      if (!before || busy) return;
      void exchange('state').then(view => { if (ticket === before && !busy) draw(view); }).catch(() => {});
    }, 50);
  } catch { ticket = undefined; byId('error').textContent = 'Fixture request denied'; }
};
byId('listen').onchange = event => void update('consent', { target: 'moderator', value: event.target.checked });
byId('transcribe').onchange = event => void update('consent', { target: 'transcript', value: event.target.checked });
byId('send').onclick = () => void update('sample', { text: byId('sample').value });
byId('next').onclick = () => void update('next');
byId('offline').onclick = () => void update('moderator-offline');
byId('leave').onclick = async () => {
  busy++;
  try { await exchange('leave'); clearInterval(interval); ticket = undefined; revision = -1; setJoined(false); }
  catch { byId('error').textContent = 'Fixture request denied'; }
  finally { busy--; }
};
`;

export async function startConferenceFixture() {
  const passes = new Map(roster.map(actor => [actor.id, randomUUID()]));
  const members = new Map();
  const notes = [], outputs = [];
  let speaker = null, moderatorOnline = true, revision = 0;
  const dispatch = (actor, event) => {
    if (event.action === 'join' && !members.has(actor.id)) {
      members.set(actor.id, { ...actor, consent: { moderator: false, transcript: false } });
      speaker ??= actor.id;
      revision++;
    }
    const self = members.get(actor.id);
    if (!self) return null;
    const advance = () => {
      const previous = roster.findIndex(person => person.id === speaker);
      for (let i = 1; i <= roster.length; i++) {
        const candidate = roster[(previous + i) % roster.length];
        if (members.has(candidate.id)) { speaker = candidate.id; return; }
      }
      speaker = null;
    };
    switch (event.action) {
      case 'join': case 'state': break;
      case 'consent':
        if (!['moderator', 'transcript'].includes(event.target) || typeof event.value !== 'boolean') return null;
        self.consent[event.target] = event.value; revision++; break;
      case 'sample': {
        if (typeof event.text !== 'string' || !event.text.trim() || event.text.length > 120) return null;
        if (speaker !== self.id) break;
        if (self.consent.transcript) notes.push({ label: self.label, text: event.text });
        if (self.consent.moderator && moderatorOnline) outputs.push({ label: self.label });
        revision++; break;
      }
      case 'next':
        if (self.role !== 'host') return null;
        advance(); revision++; break;
      case 'moderator-offline':
        if (self.role !== 'host') return null;
        moderatorOnline = false; revision++; break;
      case 'leave':
        members.delete(self.id);
        if (speaker === self.id) advance();
        revision++; break;
      default: return null;
    }
    return {
      revision, self, members: roster.filter(person => members.has(person.id)).map(person => person.label),
      speaker: roster.find(person => person.id === speaker)?.label,
      moderator: { online: moderatorOnline, outputs }, transcript: notes,
    };
  };
  const server = createServer(async (req, res) => {
    try {
      res.setHeader('cache-control', 'no-store');
      res.setHeader('content-security-policy', "default-src 'self'; object-src 'none'; base-uri 'none'");
      if (req.method === 'GET' && req.url === '/') {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(page); return;
      }
      if (req.method === 'GET' && req.url === '/fixture.mjs') {
        res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8' }).end(client); return;
      }
      if (req.method !== 'POST' || req.url !== '/fixture/event') { res.writeHead(404).end(); return; }
      const actor = roster.find(person => 'Bearer ' + passes.get(person.id) === req.headers.authorization);
      if (!actor) { res.writeHead(403).end(); return; }
      let raw = '';
      for await (const chunk of req) {
        raw += chunk.toString('utf8');
        if (raw.length > 1024) { res.writeHead(413).end(); return; }
      }
      const result = dispatch(actor, JSON.parse(raw));
      if (!result) { res.writeHead(403).end(); return; }
      res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(result));
    } catch { if (!res.headersSent) res.writeHead(400).end(); }
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  return {
    origin: 'http://127.0.0.1:' + server.address().port,
    pass: id => passes.get(id),
    close: () => new Promise((resolve, reject) => {
      server.close(error => error ? reject(error) : resolve());
      server.closeAllConnections();
    }),
  };
}
