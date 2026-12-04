// Framework-neutral lifecycle. No media or network adapter is created in this module.
const blank = { phase: 'idle', role: null, microphone: false, microphoneBusy: false, error: null };

function parseAccess(access) {
  if (!access || !['host', 'participant'].includes(access.role) ||
      typeof access.token !== 'string' || access.token.length === 0) throw Error('Invalid access');
  const server = new URL(access.serverUrl);
  const loopback = ['127.0.0.1', 'localhost', '[::1]'].includes(server.hostname);
  if ((server.protocol !== 'wss:' && !(server.protocol === 'ws:' && loopback)) ||
      server.username || server.password || server.search || server.hash) throw Error('Invalid media server');
  return { serverUrl: server.href, token: access.token, role: access.role };
}

export function createConferenceSession({ requestAccess, connectTransport, onChange = () => {} }) {
  let state = Object.freeze({ ...blank });
  let active = null;

  function set(next) {
    state = Object.freeze(next);
    onChange(state);
  }
  const patch = (delta) => set({ ...state, ...delta });
  async function close(transport) {
    if (transport) await transport.close();
  }

  async function start(invite) {
    if (active) return false;
    if (typeof invite !== 'string' || !invite.trim()) {
      set({ ...blank, phase: 'error', error: 'invite_required' });
      return false;
    }
    const current = { controller: new AbortController(), transport: null };
    active = current;
    set({ ...blank, phase: 'joining' });
    try {
      const access = parseAccess(await requestAccess(invite.trim(), current.controller.signal));
      if (active !== current) return false;
      const transport = await connectTransport({
        serverUrl: access.serverUrl, token: access.token, signal: current.controller.signal,
        onDisconnected() {
          if (active !== current) return;
          active = null;
          current.controller.abort();
          set({ ...blank, phase: 'error', error: 'disconnected' });
        },
      });
      if (active !== current) {
        await close(transport);
        return false;
      }
      current.transport = transport;
      // The adapter contract does not publish or open a microphone during connect.
      set({ ...blank, phase: 'connected', role: access.role });
      return true;
    } catch {
      if (active === current) {
        active = null;
        current.controller.abort();
        set({ ...blank, phase: 'error', error: 'join_failed' });
      }
      return false;
    }
  }

  async function setMicrophone(enabled) {
    const current = active;
    if (typeof enabled !== 'boolean' || !current?.transport ||
        state.phase !== 'connected' || state.microphoneBusy) return false;
    if (state.microphone === enabled) return true;
    patch({ microphoneBusy: true, error: null });
    try {
      await current.transport.setMicrophone(enabled);
      if (active !== current) return false;
      patch({ microphoneBusy: false, microphone: enabled });
      return true;
    } catch {
      if (active === current) patch({ microphoneBusy: false, error: 'microphone_failed' });
      return false;
    }
  }

  async function leave() {
    const current = active;
    if (!current) {
      set({ ...blank });
      return true;
    }
    active = null;
    current.controller.abort();
    set({ ...blank });
    try {
      await close(current.transport);
      return true;
    } catch {
      if (!active) patch({ error: 'disconnect_failed' });
      return false;
    }
  }

  return { getState: () => state, start, setMicrophone, leave };
}
