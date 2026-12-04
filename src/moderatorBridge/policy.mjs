// RFC #8: framework-neutral media-worker policy. Callers must authenticate room controls
// and resolve each media track to a server-known participant before invoking this module.
export function createModeratorRegistry({ openProvider, publish, onError = () => {} }) {
  const rooms = new Map();

  function start(roomId) {
    if (typeof roomId !== 'string' || !roomId) throw new TypeError('A verified room ID is required.');
    if (rooms.has(roomId)) return rooms.get(roomId).handle;
    const abort = new AbortController();
    const record = { provider: null, turn: null, epoch: 0, closed: false, handle: null };
    const current = () => !record.closed && rooms.get(roomId) === record;
    function fail(error) {
      if (!current()) return;
      stop();
      onError(roomId, error);
    }
    function stop() {
      if (record.closed) return;
      record.closed = true;
      record.turn = null;
      abort.abort();
      if (rooms.get(roomId) === record) rooms.delete(roomId);
      if (record.provider) Promise.resolve().then(() => record.provider.close()).catch(() => {});
    }
    const ready = Promise.resolve().then(() => current() ? openProvider({
      roomId,
      signal: abort.signal,
      onAudio(frame, epoch) {
        if (current() && record.turn && epoch === record.epoch) publish(roomId, frame);
      },
      onError: fail,
    }) : null).then(async provider => {
      if (!provider) return false;
      if (!current()) {
        await provider.close();
        return false;
      }
      record.provider = provider;
      return true;
    }).catch(error => {
      fail(error);
      return false;
    });
    record.handle = {
      ready,
      // Call only with the server-approved turn, and reset when the speaker leaves,
      // opts out, or the host pauses/takes over. No browser identity is accepted here.
      setTurn({ speakerId, consentForModerator, active } = {}) {
        if (!current()) return false;
        record.epoch += 1;
        record.turn = active === true && consentForModerator === true &&
          typeof speakerId === 'string' && speakerId ? { speakerId } : null;
        const epoch = record.epoch;
        const method = record.turn ? 'setTurn' : 'endTurn';
        // Installed providers must stamp output with the epoch of the queued turn,
        // not the latest epoch; otherwise stale audio could leak across a takeover.
        void ready.then(up => {
          if (up && current() && epoch === record.epoch) {
            return record.provider[method]({ epoch, speakerId: record.turn?.speakerId });
          }
        }).catch(fail);
        return Boolean(record.turn);
      },
      async sendAudio(speakerId, pcm16Mono) {
        const epoch = record.epoch;
        if (!current() || record.turn?.speakerId !== speakerId ||
            !(pcm16Mono instanceof Int16Array) || !pcm16Mono.length || pcm16Mono.length > 8000) return false;
        if (!await ready || !current() || record.epoch !== epoch ||
            record.turn?.speakerId !== speakerId) return false;
        try {
          await record.provider.sendAudio({ epoch, pcm16Mono, sampleRate: 16000 });
          return true;
        } catch (error) {
          fail(error);
          return false;
        }
      },
      stop,
    };
    rooms.set(roomId, record);
    return record.handle;
  }

  return { start, stop(roomId) { rooms.get(roomId)?.handle.stop(); } };
}

// Per-room in-memory finalized text only. Consent must be current and server-derived
// for each segment. Each provider segment ID must be stable per speaker on retries.
export function createTranscriptStore({ maxSegments = 500 } = {}) {
  if (!Number.isInteger(maxSegments) || maxSegments < 1 || maxSegments > 2000) {
    throw new RangeError('Invalid transcript capacity.');
  }
  const entries = [];
  const recentKeys = new Set();
  return {
    add({ speakerId, segmentId, startMs, endMs, text }, consentForTranscript) {
      if (consentForTranscript !== true || typeof speakerId !== 'string' || !speakerId ||
          typeof segmentId !== 'string' || !segmentId || !Number.isFinite(startMs) ||
          !Number.isFinite(endMs) || startMs < 0 || endMs < startMs ||
          typeof text !== 'string' || !text.trim()) return false;
      const key = JSON.stringify([speakerId, segmentId]);
      if (recentKeys.has(key)) return false;
      recentKeys.add(key);
      entries.push({ speakerId, segmentId, startMs, endMs, text: text.trim().slice(0, 4000), key });
      if (entries.length > maxSegments) {
        const removed = entries.shift();
        recentKeys.delete(removed.key);
      }
      return true;
    },
    snapshot() {
      return entries.map(({ key, ...entry }) => entry)
        .sort((a, b) => a.startMs - b.startMs || a.speakerId.localeCompare(b.speakerId)
          || a.segmentId.localeCompare(b.segmentId));
    },
    clear() { entries.length = 0; recentKeys.clear(); },
  };
}
