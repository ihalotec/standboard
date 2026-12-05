import { statSync, readFileSync } from 'node:fs';
import { openReport } from './private-qa-report.mjs';

async function readKey() {
  if (process.stdin.isTTY) throw new Error('Supply the base64 key from a hidden shell prompt through stdin.');
  const encoded = readFileSync(0, 'utf8').trim();
  const raw = Buffer.from(encoded, 'base64');
  if (raw.length !== 32 || raw.toString('base64') !== encoded) throw new Error('Invalid key.');
  return raw;
}
try {
  const path = process.argv[2];
  if (process.argv.length !== 3 || !path || !statSync(path).isFile() || statSync(path).size > 36_000) {
    throw new Error('Invalid report file.');
  }
  const key = await readKey();
  try { console.log(JSON.stringify(openReport(JSON.parse(readFileSync(path, 'utf8')), key), null, 2)); }
  finally { key.fill(0); }
} catch {
  console.error('Could not authenticate or read the report. Verify the file and key.');
  process.exitCode = 1;
}
