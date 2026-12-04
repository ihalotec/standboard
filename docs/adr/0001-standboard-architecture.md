# ADR 0001: StandBoard Full-Stack Collaborative Workspace Architecture

- **Status**: Accepted
- **Date**: 2026-12-03

## Context

StandBoard serves distributed remote teams across desktop and mobile viewports, combining daily standups, task tracking, manager velocity reviews, Google Tasks and Google Meet integrations, real-time AI voice interviews, live audio transcription, and deep reasoning analytics.

## Decision

1. **Express + Vite Full-Stack Runtime (`server.ts`)**:
   - All `@google/genai` SDK calls execute exclusively on the server using `process.env.GEMINI_API_KEY` so credentials never reach the browser.
   - Express REST routes (`/api/*`) handle workspace persistence in a fixed server-side JSON store (`.data/workspace.json`) with strict input validation and allowlisted enums.
   - Dedicated WebSocket upgrade paths (`/ws/live-interview` for `gemini-3.8-live`, `/ws/live-transcribe` for `gemini-3.5-transcribe-live`) bridge 16kHz client PCM input and 24kHz server PCM playback without interfering with Vite middleware.
2. **Client-Side Google Workspace OAuth via Firebase Auth**:
   - Uses `firebase/auth` popup sign-in with least-privilege Workspace scopes (`tasks`, `meetings.space.created`, `meetings.space.readonly`).
   - OAuth access tokens are cached strictly in memory and cleared on sign-out.
   - Every mutating Google Workspace operation (creating Meet spaces, creating/updating/deleting Google Tasks) requires an explicit user confirmation dialog.
3. **Pure Logic Isolation & Automated Testing**:
   - Date math, velocity scoring, carry-over filtering, input validation, CSV formula sanitization, and Meet URL validation live in `src/utils/standupLogic.ts` with deterministic unit tests in `src/utils/standupLogic.test.ts` executed via `tsx --test`.

## Consequences

- Keeps API keys and AI model orchestration strictly server-side while maintaining zero-redirect popup OAuth compatibility inside preview iframes.
- Decoupled logic modules allow fast regression testing without spinning up a browser.
- File-backed JSON persistence provides immediate state durability for single-instance workspaces; scaling to multi-instance deployments would swap the persistence adapter to a managed database.
