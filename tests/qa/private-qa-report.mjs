import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';

const AAD = 'standboard-synthetic-qa-report:v1';
const FILE = 'standboard-synthetic-qa-v1.enc.json';

function decodeBase64(value, bytes) {
  if (typeof value !== 'string' || value.length > 32_768) throw new Error('Invalid base64.');
  const result = Buffer.from(value, 'base64');
  if (result.toString('base64') !== value || !result.length || (bytes && result.length !== bytes)) {
    throw new Error('Invalid base64.');
  }
  return result;
}

export function sealReport(report, key) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, nonce, { authTagLength: 16 });
  cipher.setAAD(Buffer.from(AAD));
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(report), 'utf8'), cipher.final()]);
  return { version: 1, nonce: nonce.toString('base64'), tag: cipher.getAuthTag().toString('base64'), ciphertext: ciphertext.toString('base64') };
}

export function openReport(envelope, key) {
  if (!envelope || envelope.version !== 1 || Object.keys(envelope).length !== 4) throw new Error('Invalid report version or envelope.');
  const decipher = createDecipheriv('aes-256-gcm', key, decodeBase64(envelope.nonce, 12), { authTagLength: 16 });
  decipher.setAAD(Buffer.from(AAD));
  decipher.setAuthTag(decodeBase64(envelope.tag, 16));
  const payload = Buffer.concat([decipher.update(decodeBase64(envelope.ciphertext)), decipher.final()]);
  return JSON.parse(payload.toString('utf8'));
}

export function preparePrivateReport(env) {
  const encoded = env.QA_REPORT_KEY;
  delete env.QA_REPORT_KEY;
  if (env.QA_ENCRYPT_REPORT !== 'true') return null;
  if (env.GITHUB_ACTIONS !== 'true' || env.GITHUB_EVENT_NAME !== 'workflow_dispatch' ||
      env.GITHUB_REF !== 'refs/heads/main' || !isAbsolute(env.RUNNER_TEMP ?? '')) {
    throw new Error('Encrypted QA evidence requires the protected manual runner.');
  }
  let key;
  try { key = decodeBase64(encoded, 32); }
  catch { throw new Error('Encrypted QA evidence requires a valid 32-byte base64 QA_REPORT_KEY.'); }
  return { key, path: join(env.RUNNER_TEMP, FILE), locales: { en: null, id: null } };
}

export async function writePrivateReport(report) {
  try {
    const envelope = sealReport({ source: 'synthetic-gemini-live-qa', locales: report.locales }, report.key);
    await writeFile(report.path, JSON.stringify(envelope) + '\n', { mode: 0o600, flag: 'wx' });
  } finally {
    report.key.fill(0);
  }
}
