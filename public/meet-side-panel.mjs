const SDK_URL = 'https://www.gstatic.com/meetjs/addons/1.1.0/meet.addons.js';
const SPEAKER_SECONDS = 90;

export const demoSessions = Object.freeze([
  Object.freeze({ id: 'demo-engineering', title: 'Engineering Demo · Stand-up pagi', speakers: Object.freeze(['Alya (demo)', 'Bima (demo)', 'Citra (demo)']) }),
  Object.freeze({ id: 'demo-operations', title: 'Operations Demo · Stand-up siang', speakers: Object.freeze(['Dina (demo)', 'Eko (demo)']) }),
]);

export function selectDemoSession(id) {
  return demoSessions.find((session) => session.id === id) ?? null;
}

export function getSpeakers(session, index) {
  return {
    current: session?.speakers[index] ?? 'Selesai',
    next: session?.speakers[index + 1] ?? 'Tidak ada',
  };
}

export function getSecondsRemaining(deadline, now) {
  return deadline === null ? SPEAKER_SECONDS : Math.max(0, Math.ceil((deadline - now) / 1000));
}

export function parseProjectNumber(input) {
  return typeof input === 'string' && /^[1-9]\d{5,19}$/.test(input) ? input : null;
}

// This handshake connects only the panel to the Meet host. It is not evidence of
// StandBoard authentication or team membership.
export async function connectMeetPanel(addon, rawProjectNumber) {
  const projectNumber = parseProjectNumber(rawProjectNumber);
  if (!projectNumber || typeof addon?.createAddonSession !== 'function') {
    throw new Error('Google Meet side panel is not configured');
  }
  const session = await addon.createAddonSession({ cloudProjectNumber: projectNumber });
  return session.createSidePanelClient();
}

function loadMeetSDK(doc) {
  return new Promise((resolve, reject) => {
    const script = doc.createElement('script');
    const timeout = setTimeout(() => {
      script.remove();
      reject(new Error('Meet SDK load timed out'));
    }, 8000);
    const settle = (handler) => {
      clearTimeout(timeout);
      script.onload = script.onerror = null;
      handler();
    };
    script.src = SDK_URL;
    script.referrerPolicy = 'no-referrer';
    script.onload = () => settle(resolve);
    script.onerror = () => settle(() => reject(new Error('Meet SDK could not load')));
    doc.head.append(script);
  });
}

async function announceMeetState(win, status) {
  if (win.top === win.self) {
    status.textContent = 'Pratinjau mandiri. Video dan audio hanya berjalan di Google Meet.';
    return;
  }
  const project = parseProjectNumber(new URLSearchParams(win.location.search).get('projectNumber'));
  if (!project) {
    status.textContent = 'Nomor proyek uji belum dikonfigurasi. Panel tetap dalam mode demo.';
    return;
  }
  try {
    if (!win.meet?.addon) await loadMeetSDK(win.document);
    let timeout;
    try {
      await Promise.race([
        connectMeetPanel(win.meet?.addon, project),
        new Promise((_, reject) => {
          timeout = setTimeout(() => reject(new Error('Meet handshake timed out')), 8000);
        }),
      ]);
    } finally {
      clearTimeout(timeout);
    }
    status.textContent = 'Terhubung ke panel Google Meet. Demo lokal, tidak tersinkron ke peserta lain.';
  } catch {
    status.textContent = 'Panel Meet belum terhubung. Gunakan demo ini atau buka StandBoard di tab baru.';
  }
}

function mountPanel(win) {
  const doc = win.document;
  const form = doc.getElementById('session-form');
  if (!form) return;

  const picker = doc.getElementById('session');
  const agenda = doc.getElementById('agenda');
  const current = doc.getElementById('current');
  const next = doc.getElementById('next');
  const timer = doc.getElementById('timer');
  const start = doc.getElementById('start');
  const advance = doc.getElementById('advance');
  const notes = doc.getElementById('notes');
  const status = doc.getElementById('meet-status');

  for (const session of demoSessions) {
    const option = doc.createElement('option');
    option.value = session.id;
    option.textContent = session.title;
    picker.append(option);
  }

  let selected = null;
  let index = 0;
  let deadline = null;

  function renderTimer() {
    const remaining = getSecondsRemaining(deadline, performance.now());
    timer.textContent = Math.floor(remaining / 60) + ':' + String(remaining % 60).padStart(2, '0');
  }
  function renderSpeakers() {
    const speakers = getSpeakers(selected, index);
    current.textContent = speakers.current;
    next.textContent = speakers.next;
    start.disabled = advance.disabled = !selected || index >= selected.speakers.length;
    renderTimer();
  }
  function clearSelection() {
    selected = null;
    deadline = null;
    index = 0;
    notes.value = '';
    agenda.hidden = true;
  }

  picker.addEventListener('change', () => {
    if (selected?.id !== picker.value) clearSelection();
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const session = selectDemoSession(picker.value);
    if (!session) {
      clearSelection();
      return;
    }
    if (selected === session) return;
    clearSelection();
    selected = session;
    doc.getElementById('session-title').textContent = session.title;
    agenda.hidden = false;
    renderSpeakers();
  });
  start.addEventListener('click', () => {
    if (!selected || index >= selected.speakers.length) return;
    deadline = performance.now() + SPEAKER_SECONDS * 1000;
    renderTimer();
  });
  advance.addEventListener('click', () => {
    if (!selected || index >= selected.speakers.length) return;
    index++;
    deadline = null;
    renderSpeakers();
  });
  const ticker = setInterval(renderTimer, 250);
  win.addEventListener('pagehide', (event) => {
    if (!event.persisted) clearInterval(ticker);
  });
  void announceMeetState(win, status);
}

if (typeof window !== 'undefined') {
  // Module scripts defer until the HTML has been parsed.
  mountPanel(window);
}
