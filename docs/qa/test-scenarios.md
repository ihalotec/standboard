# Standboard release test scenarios

Scope: the Halotec repository and synthetic workspaces. No production data, outside provider credentials, self-hosted runners, or live external calls in required CI. Keep the workspace disposable and run browser journeys sequentially so state-dependent assertions remain deterministic.

| Area | Required scenarios | Evidence / boundary |
| --- | --- | --- |
| Check-in and calendar | Valid save + reload, required-field/size checks, week/date navigation, invalid dates, carry-over rules | Browser save/reload, unit calendar and validation, API rejects impossible dates |
| Tasks | Create, change status, reload, delete; invalid/mixed edits do not mutate or persist | Browser lifecycle; file-backed Elysia regression |
| Live Board | Create separate session, post and switch, draft and publish once; member/division/session isolation, legacy draft holds, explicit owner confirmation | Browser session journey; API covers multiple divisions and parallel sessions, and mocked AI ownership |
| Persistence and recovery | Corrupt file remains untouched, read-only recovery, failed write or rename leaves old disk/memory intact, recover and retry | File-backed regression and browser synthetic 503/Retry |
| Reports and reminders | CSV contains data and escapes dangerous spreadsheet formulas, weekly metrics; log-only reminder, no external delivery claim | Browser CSV + reminder, logic tests, API |
| AI Assistant, interview and transcription | Assistant sends a message and shows a mocked reply; reject unverified voice connection, close before ready, disconnect and reconnect without leaking sessions | Browser mocked reply and Bun WebSocket tests; live microphone/provider quality is outside required CI |
| Google Workspace and responsive UI | Meet link rules, Google Tasks/Meet sign-in and confirmation, mobile nav and recovery layout | URL validation and mobile Chrome smoke; real OAuth, Meet/Tasks writes and browser mic permissions need separately authorized staging UAT |
| Generated builds and audit | Locked install, unit/API, Vite build, Chrome smoke, Lighthouse HTML/JSON with a clean demo workspace | Standard GitHub-hosted runner. Lighthouse is report-only; raw speed scores do not block a merge |

## Release procedure

Test the actual PR head. Required: locked install, unit/API, build, browser smoke and a clean diff reviewed independently. Re-run tests and review on a new head after a fix. Check failure logs rather than weakening the assertion. Attach evidence and report any gap. No auto-merge on stale tests, conflicts, or unresolved merge-blocking findings. Keep integration with outside services a separate staging checklist with a disposable account and explicit authorization.

## Opt-in live Gemini QA

Run **Gemini Live QA** manually from the Actions tab on Halotec `main`. It requires
environment `gemini-live-qa` with `GEMINI_API_KEY`. Before storing a key or running the workflow, a repository owner must set **Deployment branches and tags → Selected branches and tags → Branch: `main`** on that environment and verify the rule is saved. The workflow's job-level main check is not a substitute for the environment restriction. Never disable protections just to run the smoke check. The workflow starts the same
Bun/Elysia WebSocket handlers on loopback, with a synthetic auth token and temporary
memory workspace. It runs up to four short live sessions: interview audio and turn completion,
separate English and Indonesian generated-speech transcription, and a fresh interview
connection reaching readiness. Each stage is attempted independently even when another
stage fails, but any failure leaves the run failed. It verifies local cleanup, not provider-side
cancellation or reconnect continuity for a transcription stream. Both locales require
finalized text, explicit EOF and a Copilot semantic MATCH. The old edit similarity is
used only by deterministic mocks in ordinary CI; it is not a fallback or pass signal for live QA.
The harness waits for both 1,500 ms after local EOF and 600 ms after the latest final before
asking Copilot once per locale, with the original 38-second stage deadline. These timers do not
acknowledge provider completion, and a model turn completion does not imply transcript completion.
A final that arrives during the judge turn still invalidates that verdict. QA logs include bounded
arrival counts and timing relative to EOF/judging (negative means the event arrived before the
reference), transcript lengths on timeouts, and fixed status codes,
not transcripts, prompts, or raw Copilot responses. No retries, real participant data, audio artifacts, OAuth, or deployment.
The default run publishes no transcripts; only the explicit synthetic-only
option below can publish its allowlisted evidence. The normal CI uses a mock provider without this environment
or secret, rejects interim-only, trailing-final and interrupted-turn false positives,
and checks exactly-once provider close.

Live QA also requires a fine-grained PAT in the same protected environment as
`COPILOT_GITHUB_TOKEN` with only **Copilot Requests**, no repository permissions.
Verify Copilot Free and a $0 optional paid-usage budget where billing settings offer it.
The operator must confirm the account is Copilot Free with no paid overage and intentionally
enable the manual checkbox (off by default); the token prefix is not proof of scope, and CI cannot verify the account or enforce billing.
Do not opt in unless those conditions are independently verified. Missing attestation,
credentials, unavailable quota, invalid/empty response or timeout is **NOT_EVALUATED**, a
non-success, not a transcript mismatch. A credential-free, network-disabled native runtime startup/stop check must pass before Gemini starts. The isolated GitHub Copilot runtime uses Auto
with no fixed model; it receives only the synthetic reference and final sample in an
ephemeral folder via stdin. No tools, hooks, skills, MCP, repository context or export.
At most one application prompt per locale (two across the run); vendor-side behavior,
retention and internal retry/billing are governed by GitHub, not the harness.

The RFC #8 multi-user conference is not covered by this workflow. Its next staging
scenario is three opt-in clients in the same private media room, one moderator, speaker
labels and consent, participant departure/rejoin, and moderator outage while human
audio continues. This requires the actual media integration; a Gemini-only smoke
result does not prove conference readiness.


### Optional public report (fixed synthetic data only)

1. Open **Gemini Live QA** in GitHub Actions and select **Run workflow** from
   `main`. Complete the usual protected-run requirements and check **Upload a
   PUBLIC unencrypted report from fixed synthetic fixtures only**. This is
   off by default. No report-specific key is needed. Use a fresh manual
   dispatch: **Re-run jobs** does not replay a live attempt.
2. Open the run summary and download **standboard-public-synthetic-qa**. Open
   `standboard-synthetic-qa.json` in any text editor. Anyone who can download
   artifacts from this public repository can read it for three days. A
   failed run can include available results only after a fresh sanitized report
   is written successfully. Early failures produce no artifact.
3. The English (`en`) and Indonesian (`id`) entries contain the fixed
   reference, bounded final transcript, Copilot semantic verdict, advisory
   integer score (0–100), and short reason. Missing/unavailable fields are
   null. The score does not determine pass; only a valid Copilot `MATCH`
   does. The report omits credential-looking values, and no transcript or
   reason is printed in Actions logs. Never use this feature with actual
   user or production audio.

Earlier encrypted artifacts are unchanged. Only those historical reports
still need the old password-manager key and
`tests/qa/decrypt-private-qa-report.mjs` (supply the key on stdin from a hidden
prompt). A lost historical key cannot be recovered from the artifact.

The Copilot SDK's temporary profile can hold transient session history. The
hosted runner checks a private, 64 MiB Linux tmpfs mounted with `noswap` and
`nodev,nosuid,noexec`; the normal temp directory is never used for SDK
sessions. A missing or incompatible mount stops the run before Gemini.
The job unmounts the profile after use. This does not imply provider-side
retention guarantees.
