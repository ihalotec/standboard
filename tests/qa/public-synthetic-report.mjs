import { constants } from 'node:fs';
import { mkdtemp, open, rm, writeFile } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import references from './synthetic-utterances.json' with { type: 'json' };

const REPOSITORY = 'ihalotec/standboard';
const WORKFLOW_REF = REPOSITORY + '/.github/workflows/gemini-live-qa.yml@refs/heads/main';
const REPORT_NAME = 'standboard-synthetic-qa.json';
const REDACTED = '[REDACTED: possible credential]';
const LOCALES = Object.freeze(['en', 'id']);
const hasCredentialShape = /(?:-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:bearer|basic)\s+[A-Za-z0-9/+=._-]{8,}|\b(?:github_pat_|gh[pousr]_|AIza|sk-[A-Za-z0-9_-]{2}|AKIA|ASIA|xox[baprs]-|ibk_)[A-Za-z0-9_-]{8,}|\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}|\b(?:token|secret|api[ _-]?key|authorization|password)\s*[:=]\s*["']?[A-Za-z0-9/+=._-]{8,}|(?:postgres(?:ql)?|https?):\/\/[^\/\s:@]+:[^\/\s@]+@)/i;

function safeText(value, limit, credentialValues) {
  if (typeof value !== 'string' || !value.trim() || value.length > limit) return null;
  if (hasCredentialShape.test(value) || credentialValues.some(secret => value.includes(secret))) return REDACTED;
  return value;
}

export function prepareSyntheticReport(env) {
  if (env.QA_PUBLIC_SYNTHETIC_REPORT !== 'true') return null;
  if (env.GITHUB_ACTIONS !== 'true' || env.GITHUB_EVENT_NAME !== 'workflow_dispatch' ||
      env.GITHUB_RUN_ATTEMPT !== '1' || env.GITHUB_REF !== 'refs/heads/main' || env.GITHUB_REPOSITORY !== REPOSITORY ||
      env.GITHUB_WORKFLOW_REF !== WORKFLOW_REF || !isAbsolute(env.RUNNER_TEMP ?? '') ||
      !isAbsolute(env.GITHUB_OUTPUT ?? '') || /[\r\n]/.test(env.RUNNER_TEMP)) {
    throw new Error('Public synthetic QA report requires the protected default-branch workflow.');
  }
  const fixturePaths = Object.freeze({
    en: join(env.RUNNER_TEMP, 'gemini-qa.pcm'),
    id: join(env.RUNNER_TEMP, 'gemini-qa-id.pcm'),
  });
  if (env.GEMINI_QA_PCM !== fixturePaths.en || env.GEMINI_QA_PCM_ID !== fixturePaths.id) {
    throw new Error('Public synthetic QA report requires both fixed generated fixtures.');
  }
  const credentialValues = ['GEMINI_API_KEY', 'GOOGLE_API_KEY', 'COPILOT_GITHUB_TOKEN', 'GITHUB_TOKEN', 'GH_TOKEN']
    .map(key => env[key]).filter(value => typeof value === 'string' && value.length >= 8);
  const locales = Object.fromEntries(LOCALES.map(locale => [
    locale, { reference: references[locale], finalTranscript: null, verdict: 'NOT_EVALUATED', score: null, reason: null },
  ]));
  return Object.freeze({
    fixturePaths,
    record(locale, value) {
      if (!LOCALES.includes(locale)) throw new Error('Not a synthetic QA locale.');
      const valid = ['MATCH', 'MISMATCH'].includes(value.verdict) && Number.isInteger(value.score) &&
        value.score >= 0 && value.score <= 100 && typeof value.reason === 'string' &&
        value.reason.trim() && value.reason.length <= 240;
      locales[locale] = {
        reference: references[locale],
        finalTranscript: safeText(value.finalTranscript, 600, credentialValues),
        verdict: valid ? value.verdict : 'NOT_EVALUATED',
        score: valid ? value.score : null,
        reason: valid ? safeText(value.reason, 240, credentialValues) : null,
      };
    },
    async write() {
      const report = { version: 1, source: 'synthetic-gemini-live-qa', locales };
      const directory = await mkdtemp(join(env.RUNNER_TEMP, 'standboard-public-synthetic-'));
      const path = join(directory, REPORT_NAME);
      try {
        await writeFile(path, JSON.stringify(report, null, 2) + '\n', { mode: 0o600, flag: 'wx' });
        // Only an exclusive sanitized write can authorize upload; the isolated
        // Copilot worker's environment does not contain this step output file.
        const output = await open(env.GITHUB_OUTPUT, constants.O_WRONLY | constants.O_APPEND | constants.O_NOFOLLOW);
        try {
          if (!(await output.stat()).isFile()) throw new Error('Expected a regular step output file.');
          await output.writeFile('public_report_path=' + path + '\n');
        } finally { await output.close(); }
        return path;
      } catch (error) {
        await rm(directory, { recursive: true, force: true });
        throw error;
      }
    },
  });
}
