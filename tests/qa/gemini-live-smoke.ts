import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { createStandBoardApp, getLiveSessionTracker } from '../../src/server/app';
import { createGeminiService } from '../../src/server/geminiService';
import { createMemoryWorkspaceStore } from '../../src/server/store';

const live = process.argv.includes('--live');
if (live && !process.env.GEMINI_API_KEY?.trim()) {
  throw new Error('GEMINI_API_KEY is missing from environment gemini-live-qa.');
}
const utterance = live
  ? await readFile(process.env.GEMINI_QA_PCM ?? '')
  : Buffer.alloc(3200);
if (!utterance.length || utterance.length > 320_000 || utterance.length % 2 !== 0) {
  throw new Error('QA fixture must be nonempty 16-bit PCM bounded to 10 seconds.');
}
const service = createGeminiService();
const token = randomUUID();
const app = createStandBoardApp({
  store: createMemoryWorkspaceStore(),
  verifyWsAuth: async ({ token: incoming }) =>
    incoming === token
      ? { authorized: true }
      : { authorized: false, status: 401, error: 'QA socket not authorized.' },
  gemini: live ? service : {
    ...service,
    connectLiveInterview: async ({ callbacks }) => ({
      sendRealtimeInput() {
        callbacks.onAudio('AQIDBA==');
        callbacks.onTurnComplete();
      },
      close() {},
    }),
    connectLiveTranscribe: async ({ callbacks }) => ({
      sendRealtimeInput() { callbacks.onFinal('Synthetic standup test'); },
      close() {},
    }),
  },
});
app.listen({ port: 0, hostname: '127.0.0.1' });
const server = app.server;
if (!server) throw new Error('QA loopback server did not start.');
const sockets = new Set<WebSocket>();

async function session(kind: 'interview' | 'transcribe' | 'reconnect') {
  const path = kind === 'transcribe' ? 'live-transcribe' : 'live-interview';
  const params = new URLSearchParams({
    token, memberName: 'QA Member', divisionName: 'QA Team', voice: 'Zephyr', language: 'en',
  });
  const ws = new WebSocket('ws://127.0.0.1:' + server.port + '/ws/' + path + '?' + params);
  sockets.add(ws);
  let ready = false, audio = false, turnDone = false;
  try {
    await new Promise<void>((pass, fail) => {
      const alarm = setTimeout(() => fail(new Error(kind + ' exceeded the smoke-test deadline.')), live ? 38_000 : 4_000);
      const done = () => { clearTimeout(alarm); pass(); };
      const stop = (message: string) => { clearTimeout(alarm); fail(new Error(kind + ': ' + message)); };
      ws.addEventListener('error', () => stop('loopback WebSocket transport error.'));
      ws.addEventListener('close', () => stop('closed before required events.'));
      ws.addEventListener('message', e => {
        let m;
        try { m = JSON.parse(String(e.data)); } catch { stop('invalid event JSON.'); return; }
        if (m.type === 'error') {
          // Never echo the provider error body or credentials into the public run log.
          const providerStatus = String(m.error ?? '').match(/\b(400|401|403|404|429|500|503|1008|1011)\b/)?.[1];
          stop('provider reported an error' + (providerStatus ? ' (' + providerStatus + ')' : '') + '.');
          return;
        }
        if (m.type === 'closed') { stop('provider closed the session.'); return; }
        if (m.type === 'ready' && !ready) {
          ready = true;
          if (kind === 'reconnect') { done(); return; }
          if (kind === 'interview') {
            ws.send(JSON.stringify({ text: 'Say one short greeting only in English.' }));
          } else {
            void (async () => {
              const pcm = Buffer.concat([utterance, Buffer.alloc(live ? 48_000 : 0)]);
              for (let offset = 0; offset < pcm.length; offset += 3200) {
                if (ws.readyState !== WebSocket.OPEN) return;
                ws.send(JSON.stringify({ audio: pcm.subarray(offset, offset + 3200).toString('base64') }));
                if (live) await sleep(100);
              }
            })().catch(() => stop('could not send QA audio.'));
          }
        } else if (ready && m.type === 'audio' && typeof m.audio === 'string' && Buffer.from(m.audio, 'base64').length) {
          audio = true;
        } else if (ready && m.type === 'turnComplete') {
          turnDone = true;
        } else if (ready && kind === 'transcribe' && m.type === 'final' && typeof m.text === 'string' && /\bstand[\s-]*up\b/i.test(m.text)) {
          done();
        }
        if (kind === 'interview' && audio && turnDone) done();
      });
    });
  } finally {
    ws.close();
  }
  const tracker = getLiveSessionTracker(app);
  for (let i = 0; i < 40 && tracker?.activeCount(); i++) await sleep(25);
  if (tracker?.activeCount() !== 0) throw new Error(kind + ': session cleanup not observed.');
  console.log('PASS ' + kind + ' (' + (live ? 'live provider' : 'mock provider') + ')');
}

try {
  await session('interview');
  await session('transcribe');
  await session('reconnect');
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Unknown smoke-test failure.');
  process.exitCode = 1;
} finally {
  for (const ws of sockets) ws.close();
  getLiveSessionTracker(app)?.closeAll();
  server.stop(true);
}
