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
