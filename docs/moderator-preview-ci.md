# Moderator preview: verification on a GitHub-hosted runner

This is an isolated verification branch for RFC #8, not a deployment or a replacement for the repository's issue-to-PR guardrails. The workflow only runs on pushes to `ci/dot-standboard-moderator-e2e`. It uses a read-only token, no provider keys or environments, and a 12-minute cap.

| Gate | Acceptance |
| --- | --- |
| Unit | Moderator reducer and existing stand-up suite pass. |
| Build | Frozen Bun lockfile installs; Vite production bundle builds. |
| Browser | Chromium opens the built `/labs/ai-moderator` over loopback. Synthetic actors exercise independent consent, host-only controls, turn changes, takeover, and reload. No external network is needed. The shell’s Google Fonts stylesheet is locally fulfilled with empty CSS; unexpected external requests are blocked and fail the test. |

Record the tested commit and Actions run URL with the RFC. Keep feature acceptance separate from deploy approval. If adopted later, independently review changes to PR triggers and required checks before enabling them, and do not expose credentials to fork builds.

A passing run does **not** verify microphone consent, actual LiveKit participants, Gemini responses, server-side access checks, or transcript persistence. Those need a separate approved private integration test with synthetic participants as described in the RFC.

When setting up this branch via the Git refs API, use a normal branch update to trigger the push workflow; creating the ref does not guarantee a push event.
