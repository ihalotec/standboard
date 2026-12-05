import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { COMPARISON, judgePrompt, parseVerdict } from './copilot-transcript-judge.mjs';

function installedSdk(root) {
  const spec = join(root, 'node_modules/@microsoft/copilot-sdk/package.json');
  if (JSON.parse(readFileSync(spec, 'utf8')).version !== '2.0.8') throw Error('Unexpected SDK version');
  return createRequire(spec)('@microsoft/copilot-sdk');
}

export function judgeSessionOptions(cwd) {
  return {
    workingDirectory: cwd,
    enableConfigDiscovery: false,
    tools: { availableTools: [], definitions: [], manageScheduleEnabled: false },
    permissions: { onRequest: () => ({ kind: 'reject' }) },
    agents: { includedBuiltinAgents: [], definitions: [] },
    skills: { enabled: false, includedBuiltinSkills: [] },
    hooks: { enableRepositoryHooks: false, enableHostHooks: false, directories: [] },
    mcp: { servers: {}, disabledServers: ['github-mcp-server', 'WorkIQ', 'browser-use', 'computer-use'] },
    plugins: { directories: [] },
    instructions: { skipCustomInstructions: true, onDemandDiscovery: false },
    git: { enableHostGitOperations: false },
    execution: { maxToolTurns: 1 },
    state: { infiniteSessions: { enabled: false }, skipEmbeddingRetrieval: true },
    github: { telemetryEnabled: false },
    events: { streaming: false },
  };
}

async function run() {
  const sdk = installedSdk(process.env.COPILOT_QA_SDK_ROOT ?? '');
  if (typeof sdk.CopilotClient !== 'function' || typeof sdk.RuntimeConnection?.forInProcess !== 'function') throw Error('Unsupported SDK');

  if (process.argv.includes('--check')) {
    if (process.env.COPILOT_GITHUB_TOKEN || process.env.GH_TOKEN || process.env.GITHUB_TOKEN) throw Error('Credential-free preflight only');
    const client = new sdk.CopilotClient({
      mode: 'empty',
      runtime: sdk.RuntimeConnection.forInProcess({ baseDirectory: process.cwd() }),
      github: { useLoggedInUser: false },
      observability: { logLevel: 'none' },
    });
    try { await client.start(); }
    finally { if ((await client.stop()).length) throw Error('Native runtime did not stop cleanly'); }
    return;
  }
  let input = '';
  for await (const chunk of process.stdin) {
    input += String(chunk);
    if (input.length > 4200) throw Error('Oversize input');
  }
  const { locale, sample } = JSON.parse(input);
  const prompt = judgePrompt(locale, sample);
  const token = process.env.COPILOT_GITHUB_TOKEN;
  if (!token || !prompt) throw Error('Missing protected judge input');
  const cwd = process.cwd();
  const client = new sdk.CopilotClient({
    mode: 'empty',
    runtime: sdk.RuntimeConnection.forInProcess({ baseDirectory: cwd }),
    github: { token, useLoggedInUser: false },
    observability: { logLevel: 'none' },
  });
  try {
    // No fixed model: the fresh Free-account session uses Auto.
    const session = await client.createSession(judgeSessionOptions(cwd));
    const result = await session.sendAndWait(prompt, 9000);
    const verdict = parseVerdict(result?.data?.content);
    await session.disconnect();
    if (verdict.verdict === COMPARISON.NOT_EVALUATED) process.exitCode = 1;
    else process.stdout.write(JSON.stringify(verdict));
  } finally {
    await client.stop();
  }
}

if (process.argv[1]?.endsWith('/copilot-transcript-worker.mjs')) {
  run().catch(() => { process.exitCode = 1; });
}
