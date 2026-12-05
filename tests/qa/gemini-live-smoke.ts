import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { createStandBoardApp, getLiveSessionTracker } from '../../src/server/app';
import { createGeminiService } from '../../src/server/geminiService';
import { createMemoryWorkspaceStore } from '../../src/server/store';
import { CHUNK_BYTES, CHUNK_MS, validateSpeechFixture } from './synthetic-speech.mjs';

const live = process.argv.includes('--live');
if (live && !process.env.GEMINI_API_KEY?.trim()) {
  throw new Error('GEMINI_API_KEY is missing from environment gemini-live-qa.');
}
const utterance = live
  ? await readFile(process.env.GEMINI_QA_PCM ?? '')
  : Buffer.alloc(CHUNK_BYTES);
if (live) validateSpeechFixture(utterance);
if (!utterance.length || utterance.length > 320_000 || utterance.length % 2 !== 0) {
  throw new Error('QA fixture must be nonempty 16-bit PCM bounded to 10 seconds.');
}
const protocolCounts = {
  sdk_audio: 0, sdk_eof: 0, sdk_interim: 0, sdk_final: 0, sdk_other: 0,
};
const service = createGeminiService({
  observeTranscription(event) { protocolCounts[event] = Math.min(999, protocolCounts[event] + 1); },
});
const token = randomUUID();
let mockInterrupted = false;
let mockSuppressFinal = false;
let mockCloseCount = 0;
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
        if (mockInterrupted) callbacks.onInterrupted();
        callbacks.onTurnComplete();
      },
      close() { mockCloseCount++; },
    }),
    connectLiveTranscribe: async ({ callbacks }) => {
      let audioSeen = false;
      return {
        sendRealtimeInput({ audio, audioStreamEnd }) {
          if (audio) {
            audioSeen = true;
            // A plausible interim result must not pass the QA smoke test.
            callbacks.onInterim('This is a stand-up test.');
          }
          if (audioStreamEnd && audioSeen && !mockSuppressFinal) {
            audioSeen = false;
            callbacks.onFinal('This is a');
            callbacks.onFinal('stand-up test.');
          }
        },
        close() { mockCloseCount++; },
      };
    },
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
  let finalWords = '';
  let audioChunks = 0, inputEnded = false, interimEvents = 0, finalEvents = 0;
  const closeCountBefore = mockCloseCount;
  try {
    await new Promise<void>((pass, fail) => {
      const alarm = setTimeout(() => {
        const detail = kind === 'transcribe'
          ? ` (ready=${ready}, chunks=${audioChunks}, eof=${inputEnded}, interim=${interimEvents}, final=${finalEvents})` +
            (live ? ` (sdkAudio=${protocolCounts.sdk_audio}, sdkEof=${protocolCounts.sdk_eof}, sdkInterim=${protocolCounts.sdk_interim}, sdkFinal=${protocolCounts.sdk_final}, sdkOther=${protocolCounts.sdk_other})` : '')
          : '';
        fail(new Error(kind + ' exceeded the smoke-test deadline' + detail + '.'));
      }, live ? 38_000 : 4_000);
      const done = () => { clearTimeout(alarm); pass(); };
      const finishTranscription = () => {
        const normalized = finalWords.replace(/[^\p{L}\p{N}]+/gu, ' ').toLowerCase()
          .replace(/\bstand\s+up\b/g, 'standup');
        if (inputEnded && /\bthis is a standup test\b/.test(normalized)) done();
      };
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
        if (kind === 'interview' && m.type === 'interrupted') {
          stop('provider interrupted the response.');
          return;
        }
        if (m.type === 'ready' && !ready) {
          ready = true;
          if (kind === 'reconnect') { done(); return; }
          if (kind === 'interview') {
            ws.send(JSON.stringify({ text: 'Say one short greeting only in English.' }));
          } else {
            void (async () => {
              for (let offset = 0; offset < utterance.length; offset += CHUNK_BYTES) {
                if (ws.readyState !== WebSocket.OPEN) return;
                ws.send(JSON.stringify({ audio: utterance.subarray(offset, offset + CHUNK_BYTES).toString('base64') }));
                audioChunks++;
                // Let each packet's real-time duration elapse before the next one or EOF.
                if (live) await sleep(CHUNK_MS);
              }
              if (ws.readyState !== WebSocket.OPEN) return;
              ws.send(JSON.stringify({ audioStreamEnd: true }));
              inputEnded = true;
              finishTranscription();
            })().catch(() => stop('could not send QA audio.'));
          }
        } else if (ready && m.type === 'audio' && typeof m.audio === 'string' && Buffer.from(m.audio, 'base64').length) {
          audio = true;
        } else if (ready && m.type === 'turnComplete') {
          turnDone = true;
        } else if (ready && kind === 'transcribe' && m.type === 'interim') {
          interimEvents++;
        } else if (ready && kind === 'transcribe' && m.type === 'final' && typeof m.text === 'string') {
          finalEvents++;
          finalWords = (finalWords + ' ' + m.text).slice(-600);
          finishTranscription();
        }
        if (kind === 'interview' && audio && turnDone) done();
      });
    });
  } finally {
    ws.close();
    const tracker = getLiveSessionTracker(app);
    for (let i = 0; i < 40 && tracker?.activeCount(); i++) await sleep(25);
    if (tracker?.activeCount() !== 0) throw new Error(kind + ': local session cleanup not observed.');
    if (!live && mockCloseCount !== closeCountBefore + 1) {
      throw new Error(kind + ': expected exactly one close of the mock provider session.');
    }
  }
  console.log('PASS ' + kind + ' (' + (live ? 'live provider' : 'mock provider') + ')');
}

try {
  await session('interview');
  await session('transcribe');
  await session('reconnect');
  if (!live) {
    mockSuppressFinal = true;
    let rejectedWithoutFinal = false;
    try {
      await session('transcribe');
    } catch (error) {
      if (!(error instanceof Error) || !/eof=true, interim=1, final=0/.test(error.message)) throw error;
      rejectedWithoutFinal = true;
    }
    if (!rejectedWithoutFinal) throw new Error('Interim-only transcription incorrectly passed.');
    console.log('PASS interim-only transcription rejected (mock provider)');
    mockInterrupted = true;
    let rejectedAsInterrupted = false;
    try {
      await session('interview');
    } catch (error) {
      if (!(error instanceof Error) || !error.message.includes('provider interrupted the response')) throw error;
      rejectedAsInterrupted = true;
    }
    if (!rejectedAsInterrupted) throw new Error('An interrupted interview incorrectly passed.');
    console.log('PASS interrupted turn rejected (mock provider)');
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Unknown smoke-test failure.');
  process.exitCode = 1;
} finally {
  for (const ws of sockets) ws.close();
  getLiveSessionTracker(app)?.closeAll();
  server.stop(true);
}
