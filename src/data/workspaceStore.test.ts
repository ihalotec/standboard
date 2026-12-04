import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createSeedWorkspace } from './seedWorkspace';
import { openWorkspace, WorkspaceRecoveryRequired } from './workspaceStore';

test('first startup seeds a missing file; restart reads it without re-seeding', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'standboard-init-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'data', 'workspace.json');
  const seed = createSeedWorkspace();
  assert.deepEqual(openWorkspace(file, () => seed), seed);
  const saved = fs.readFileSync(file);
  assert.deepEqual(openWorkspace(file, () => assert.fail('must not reseed')), JSON.parse(saved.toString()));
  assert.deepEqual(fs.readFileSync(file), saved);
});

test('malformed and wrong-shape files remain byte-identical during recovery', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'standboard-recover-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'workspace.json');
  for (const bytes of [Buffer.from('{"tasks":['), Buffer.from('{"members":[],"entries":[]}')]) {
    fs.writeFileSync(file, bytes);
    assert.throws(() => openWorkspace(file, () => assert.fail('must not reseed')), WorkspaceRecoveryRequired);
    assert.deepEqual(fs.readFileSync(file), bytes);
  }
});

test('a workspace file appearing after the first read is not overwritten', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'standboard-race-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'workspace.json');
  assert.throws(() => openWorkspace(file, () => {
    fs.writeFileSync(file, 'concurrent content');
    return createSeedWorkspace();
  }), WorkspaceRecoveryRequired);
  assert.equal(fs.readFileSync(file, 'utf8'), 'concurrent content');
});
