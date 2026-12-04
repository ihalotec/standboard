import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
async function start(cwd, port, t) {
  const proc = spawn(process.execPath, [
    '--import', pathToFileURL(resolve(root, 'node_modules/tsx/dist/loader.mjs')).href,
    resolve(root, 'server.ts'),
  ], { cwd, env: { ...process.env, PORT: String(port), NODE_ENV: 'production', GEMINI_API_KEY: '' } });
  const exit = once(proc, 'exit');
  let output = '';
  for (const stream of [proc.stdout, proc.stderr]) {
    stream.on('data', chunk => { output += chunk; });
  }
  t.after(async () => {
    if (proc.exitCode === null && proc.signalCode === null) proc.kill();
    await exit;
    await rm(cwd, { recursive: true, force: true });
  });
  const request = (url, method = 'GET', body) => fetch('http://127.0.0.1:' + port + url, {
    method, ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(2000),
  });
  for (let i = 0; i < 70; i++) {
    try { await request('/api/health'); return request; } catch {}
    if (proc.exitCode !== null) break;
    await delay(100);
  }
  throw Error('Server did not start: ' + output);
}

test('recovery mode preserves original bytes and blocks mutation', async t => {
  const cwd = await mkdtemp(join(tmpdir(), 'standboard-corrupt-'));
  await mkdir(join(cwd, '.data'));
  const file = join(cwd, '.data', 'workspace.json');
  const fixture = '{"members":';
  await writeFile(file, fixture);
  const request = await start(cwd, 4175, t);
  for (const [route, method] of [['/api/workspace','GET'], ['/api/tasks','POST']]) {
    const res = await request(route, method);
    assert.equal(res.status, 503);
    assert.equal((await res.json()).code, 'WORKSPACE_RECOVERY_REQUIRED');
  }
  assert.equal(await readFile(file,'utf8'), fixture);
});

test('date validation is atomic; reminders report logged-only', async t => {
  const cwd = await mkdtemp(join(tmpdir(), 'standboard-fresh-'));
  const request = await start(cwd, 4176, t);
  const payload = { title: 'Synthetic due date', project: 'Demo project', divisionId: 'engineering', assigneeId: 'fixture', dueDate: '2027-02-29' };
  const bad = await request('/api/tasks','POST',payload);
  assert.equal(bad.status, 400);
  const good = await request('/api/tasks','POST',{ ...payload, dueDate: '2028-02-29' });
  assert.equal(good.status, 201);
  const { task } = await good.json();
  const badEdit = await request('/api/tasks/'+task.id,'PATCH',{ title:'Must not persist', dueDate:'2028-13-01' });
  assert.equal(badEdit.status, 400);
  const workspace = await (await request('/api/workspace')).json();
  const saved = workspace.tasks.find(item => item.id === task.id);
  assert.equal(saved.title, payload.title);
  assert.equal(saved.dueDate,'2028-02-29');
  const rem = await request('/api/reminders/engineering/send','POST',{ recipientNames: ['Synthetic team'] });
  assert.equal(rem.status, 200);
  const result = await rem.json();
  assert.equal(result.deliveryStatus, 'logged_only');
  assert.equal(result.workspace.reminderLogs[0].id, result.log.id);
});
