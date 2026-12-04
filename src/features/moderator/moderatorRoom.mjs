// Provider-free state for RFC #8. This is not a production authorization layer.
export function createRoom() {
  return {
    host: 'ayu', speaker: 'ayu', mode: 'active', consent: {},
    people: [
      { id: 'ayu', name: 'Ayu', role: 'Host' },
      { id: 'bima', name: 'Bima', role: 'Engineering' },
      { id: 'citra', name: 'Citra', role: 'Operations' },
    ], transcription: true, transcript: [], moderator: [],
  };
}

export function reduceRoom(room, event) {
  if (!room.people.some(p => p.id === event.actor)) return room;
  const host = event.actor === room.host;
  const consent = room.consent[event.actor] ?? {};
  switch (event.type) {
    case 'consent':
      if (!['moderator', 'transcript'].includes(event.target)) return room;
      return { ...room, consent: { ...room.consent, [event.actor]: {
        ...consent, [event.target]: event.allowed === true,
      } } };
    case 'next':
      if (!host) return room;
      return { ...room, speaker: room.people[(room.people.findIndex(p => p.id === room.speaker) + 1) % room.people.length].id };
    case 'pause':
      if (!host) return room;
      return { ...room, mode: room.mode === 'active' ? 'paused' : 'active' };
    case 'takeover':
      return host ? { ...room, mode: 'manual' } : room;
    case 'transcription':
      return host ? { ...room, transcription: !room.transcription } : room;
    case 'sample': {
      if (typeof event.id !== 'string' || !Number.isFinite(event.at) ||
          typeof event.text !== 'string' || !event.text.trim()) return room;
      const entry = { id: event.id, speaker: event.actor, at: event.at, text: event.text };
      const transcript = room.transcription && consent.transcript &&
        !room.transcript.some(e => e.id === event.id)
        ? [...room.transcript, entry].sort((a, b) => a.at - b.at || a.id.localeCompare(b.id))
        : room.transcript;
      const moderator = room.mode === 'active' && room.speaker === event.actor &&
        consent.moderator && !room.moderator.some(e => e.id === event.id)
        ? [...room.moderator, { ...entry, text: 'Terima kasih. Ada blocker yang perlu tim bantu hari ini?' }]
        : room.moderator;
      return transcript === room.transcript && moderator === room.moderator
        ? room : { ...room, transcript, moderator };
    }
    default:
      return room;
  }
}
