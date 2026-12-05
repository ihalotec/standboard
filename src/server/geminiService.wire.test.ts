import { expect, test } from 'bun:test';
import { GoogleGenAI } from '@google/genai';
import { createStandBoardApp, getLiveSessionTracker } from './app';
import { createGeminiService, type TranscriptionProtocolEvent } from './geminiService';
import { createMemoryWorkspaceStore } from './store';
import { buildLiveGeminiClientOptions } from '../utils/standupLogic';

test('pinned Gemini SDK transmits PCM and EOF and routes transcripts over a loopback WebSocket', async () => {
  const wire: Record<string, any>[] = [];
  const events: TranscriptionProtocolEvent[] = [];
  const transcript: Array<{ type: string; text?: string }> = [];
  let path = '';
  let providerClosed = false;

  const fake = Bun.serve({
    hostname: '127.0.0.1',
    port: 0,
    fetch(request, server) {
      path = new URL(request.url).pathname;
      if (server.upgrade(request)) return;
      return new Response('Expected WebSocket upgrade', { status: 400 });
    },
    websocket: {
      message(ws, data) {
        const frame = JSON.parse(String(data));
        wire.push(frame);
        if (frame.setup) ws.send(JSON.stringify({ setupComplete: {} }));
        if (frame.realtimeInput?.audio){
          ws.send(JSON.stringify({ serverContent: { interimInputTranscription: { text: 'Synthetic interim' } } }));
        }
        if (frame.realtimeInput?.audioStreamEnd) {
          ws.send(JSON.stringify({ serverContent: { inputTranscription: { text: 'Synthetic final' } } }));
        }
      },
      close() { providerClosed = true; },
    },
  });

  const token = 'loopback-test-token';
  const options = buildLiveGeminiClientOptions('fixture-not-a-provider-credential');
  const service = createGeminiService({
    createLiveClient: () => new GoogleGenAI({
      ...options,
      vertexai: false,
      httpOptions: { ...options.httpOptions, baseUrl: 'http://127.0.0.1:' + fake.port },
    }),
    observeTranscription: event => events.push(event),
  });
  const app = createStandBoardApp({
    store: createMemoryWorkspaceStore(),
    gemini: service,
    verifyWsAuth: async (input) => ({ authorized: input.token === token }),
  });
  app.listen({ hostname: '127.0.0.1', port: 0 });
  const server = app.server!;
  const tracker = getLiveSessionTracker(app)!;
  const browser = new WebSocket('ws://127.0.0.1:' + server.port + '/ws/live-transcribe?token=' + token);
  const audio = 'AQIDBA==';
  try {
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Loopback SDK final did not arrive.')), 3000);
      const stop = (err?: Error) => {
        clearTimeout(timeout);
        if (err) reject(err);
        else resolve();
      };
      browser.onmessage = e => {
        const msg = JSON.parse(String(e.data));
        if (msg.type === 'ready') {
          browser.send(JSON.stringify({ audio }));
          browser.send(JSON.stringify({ audioStreamEnd: true }));
        }
        if (msg.type === 'interim' || msg.type === 'final') transcript.push(msg);
        if (msg.type === 'final') stop();
        if (msg.type === 'error' || msg.type === 'closed') stop(new Error('Loopback SDK failed early.'));
      };
      browser.onerror = () => stop(new Error('Loopback app socket rejected.'));
    });
    expect('/' + path.replace(/^\/+/, '')).toBe('/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent');
    expect(wire).toHaveLength(3);
    expect(wire[0].setup.model).toBe('models/gemini-3.5-transcribe-live');
    expect(wire[0].setup.generationConfig.responseModalities).toEqual(['TEXT']);
    expect(wire[0].setup.inputAudioTranscription).toBeDefined();
    expect(wire[0].setup.realtimeInputConfig?.automaticActivityDetection?.disabled).not.toBe(true);
    expect(wire[1]).toEqual({ realtimeInput: { audio: { data: audio, mimeType: 'audio/pcm;rate=16000' } } });
    expect(wire[2]).toEqual({ realtimeInput: { audioStreamEnd: true } });
    expect(transcript).toEqual([
      { type: 'interim', text: 'Synthetic interim' },
      { type: 'final', text: 'Synthetic final' },
    ]);
    expect(events.filter(event => event === 'sdk_audio' || event === 'sdk_eof')).toEqual(['sdk_audio', 'sdk_eof']);
    expect(events.filter(event => event === 'sdk_interim' || event === 'sdk_final')).toEqual(['sdk_interim', 'sdk_final']);
    browser.close();
    for (let i = 0; i < 35 && (!providerClosed || tracker.activeCount()); i++) await Bun.sleep(20);
    expect(tracker.activeCount()).toBe(0);
    expect(providerClosed).toBe(true);
  } finally {
    browser.close();
    tracker.closeAll();
    server.stop(true);
    fake.stop(true);
  }
}, 5000);
