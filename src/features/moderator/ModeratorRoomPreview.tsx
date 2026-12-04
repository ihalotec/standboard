import { useReducer, useRef, useState } from 'react';
import { createRoom, reduceRoom } from './moderatorRoom.mjs';

const panel = 'rounded-2xl border border-slate-200 bg-white p-5';
const button = 'rounded-lg border border-slate-300 px-3 py-2 text-sm hover:bg-slate-100 disabled:opacity-40';
const fixtures: Record<string, string> = {
  ayu: 'Kemarin aku cek agenda. Hari ini aku review daftar blocker.',
  bima: 'Build demo sudah siap. Aku masih menunggu hasil tes browser.',
  citra: 'Checklist operasi selesai. Hari ini aku siapkan tiga akun uji.',
};

export function ModeratorRoomPreview() {
  const [room, dispatch] = useReducer(reduceRoom, undefined, createRoom);
  const [actor, setActor] = useState('ayu');
  const sequence = useRef(0);
  const letter = (id: string) => room.people.find(person => person.id === id)?.name ?? 'Unknown';
  const host = actor === room.host;

  return <main className="min-h-screen bg-slate-50 px-5 py-9 text-slate-900">
    <div className="mx-auto max-w-5xl space-y-5">
      <header className="space-y-2">
        <a className="text-sm underline" href="/">Kembali ke Standboard</a>
        <p className="text-xs font-bold uppercase tracking-widest text-indigo-700">RFC #8 · Simulasi lokal</p>
        <h1 className="text-3xl font-semibold">Ruang stand-up dengan moderator AI</h1>
        <p className="text-sm text-slate-600">Tiga peserta uji, satu moderator simulasi. Mikrofon, LiveKit, dan Gemini tidak terhubung. Data hilang saat halaman dimuat ulang.</p>
      </header>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className={panel} aria-labelledby="roster">
          <h2 className="mb-3 font-semibold" id="roster">Peserta dan giliran</h2>
          <ul className="mb-4 space-y-2">{room.people.map(person =>
            <li key={person.id} className="flex justify-between rounded-lg bg-slate-50 p-3">
              <span>{person.name} · {person.role}</span>
              {room.speaker === person.id && <strong className="text-indigo-700">Giliran bicara</strong>}
            </li>)}</ul>
          <label className="flex items-center gap-3" htmlFor="demo-actor">Simulasikan sebagai
            <select id="demo-actor" className={button} value={actor} onChange={event => setActor(event.target.value)}>
              {room.people.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}
            </select>
          </label>
          <fieldset className="my-4 space-y-2">
            <legend className="font-semibold">Izin peserta simulasi</legend>
            {([['moderator', 'Moderator boleh mendengar saat giliranku'], ['transcript', 'Sertakan ucapanku dalam transkrip']] as const).map(([target, label]) =>
              <label key={target} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={room.consent[actor]?.[target] ?? false}
                  onChange={event => dispatch({ type: 'consent', actor, target, allowed: event.target.checked })} />{label}
              </label>)}
          </fieldset>
          <button className={button} type="button" onClick={() => {
            const at = ++sequence.current;
            dispatch({ type: 'sample', actor, id: String(at), at, text: fixtures[actor] });
          }}>Kirim ucapan contoh</button>
        </section>
        <section className={panel} aria-labelledby="moderator">
          <h2 className="font-semibold" id="moderator">Kontrol host</h2>
          <p className="my-3 text-sm" role="status">Moderator: {room.mode === 'active' ? 'aktif' : room.mode === 'paused' ? 'dijeda' : 'manual'} · Transkrip: {room.transcription ? 'aktif' : 'nonaktif'}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={button} disabled={!host} onClick={() => dispatch({ type: 'next', actor })}>Giliran berikutnya</button>
            <button type="button" className={button} disabled={!host} onClick={() => dispatch({ type: 'pause', actor })}>{room.mode === 'active' ? 'Jeda moderator' : 'Aktifkan moderator'}</button>
            <button type="button" className={button} disabled={!host} onClick={() => dispatch({ type: 'takeover', actor })}>Ambil alih</button>
            <button type="button" className={button} disabled={!host} onClick={() => dispatch({ type: 'transcription', actor })}>{room.transcription ? 'Matikan transkrip' : 'Nyalakan transkrip'}</button>
          </div>
          <h3 className="mb-2 mt-6 font-medium">Respons moderator simulasi</h3>
          <ul className="space-y-2 text-sm" aria-live="polite">
            {room.moderator.length === 0 && <li>Belum ada respons.</li>}
            {room.moderator.map(entry => <li key={entry.id}><strong>Ke {letter(entry.speaker)}:</strong> {entry.text}</li>)}
          </ul>
        </section>
      </div>
      <section className={panel} aria-labelledby="transcript">
        <h2 className="mb-3 font-semibold" id="transcript">Transkrip simulasi</h2>
        <ol className="space-y-2 text-sm" aria-live="polite">
          {room.transcript.length === 0 && <li>Belum ada ucapan yang disetujui untuk transkrip.</li>}
          {room.transcript.map(entry => <li key={entry.id}><span className="mr-2 text-slate-500">#{entry.at}</span><strong>{letter(entry.speaker)}:</strong> {entry.text}</li>)}
        </ol>
      </section>
    </div>
  </main>;
}
