import fs from 'node:fs';
import path from 'node:path';
import type { WorkspaceState } from '../types/standup';

const workspaceLists = [
  'divisions', 'members', 'entries', 'tasks', 'reminders', 'reminderLogs',
  'holidays', 'meetSpaces', 'liveMessages', 'liveDrafts',
] as const satisfies readonly (keyof WorkspaceState)[];

function hasWorkspaceLists(value: unknown): value is WorkspaceState {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return workspaceLists.every((key) => Array.isArray(record[key]));
}

export class WorkspaceRecoveryRequired extends Error {
  constructor(file: string, cause: unknown) {
    super(`Workspace recovery required for ${file}; existing data was not replaced.`, { cause });
    this.name = 'WorkspaceRecoveryRequired';
  }
}

export function openWorkspace(file: string, createSeed: () => WorkspaceState): WorkspaceState {
  let raw: string;
  try {
    raw = fs.readFileSync(file, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw new WorkspaceRecoveryRequired(file, error);
    }
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const seed = createSeed();
      // Exclusive create protects against files appearing after the read.
      fs.writeFileSync(file, JSON.stringify(seed, null, 2), { encoding: 'utf8', flag: 'wx' });
      return seed;
    } catch (initializationError) {
      throw new WorkspaceRecoveryRequired(file, initializationError);
    }
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!hasWorkspaceLists(parsed)) throw new Error('Invalid workspace shape.');
    return parsed;
  } catch (error) {
    throw new WorkspaceRecoveryRequired(file, error);
  }
}
