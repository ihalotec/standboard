# ADR 0002: Google Meet side panel rollout

**Status:** Proposed, pilot only. **Tracking:** [RFC #1](https://github.com/ihalotec/standboard/issues/1).

## Decision

Google Meet owns the video and audio. Standboard owns the agenda, speaker order, timer, and notes. Add a Standboard side-panel entry point using Google's Meet add-ons SDK. Keep today's **Join Meet** link and standalone Standboard experience available without the add-on. Do not embed the Google Meet site in Standboard or treat Gemini Live dictation as access to a meeting's audio.

## Implementation sequence

| Stage | Deliverable | Evidence to collect |
| --- | --- | --- |
| 1. Local demo | Render the narrow panel with fictional sessions and people. Show current/next speaker, timer and demo notes. Provide a clear standalone fallback when the SDK or host context is unavailable. | Stub the SDK. Confirm explicit session selection, correct speaker transitions, reset or isolation between demo sessions, and failure handling. Do not load live workspace data. |
| 2. Private Meet installation | Deploy the exact reviewed build to an approved HTTPS test origin. Use a separate test Google Cloud project, test install, and add-on manifest referencing the test side-panel URL and allowed origins. Initialize the add-on session after the page is ready. | In a supported test browser, open an actual Meet call as an authorized tester, launch the panel, and confirm Meet video and the panel are visible together. Verify the standalone link still works. Check workspace admin and tester policy first. |
| 3. Session binding and access | Add a Standboard server-side identity and team membership check before reading or writing real session data. Host chooses the team and stand-up session explicitly; participants get only permitted data and actions. Treat the Meet context as a hint, not authorization. | Two test identities (member and non-member) in the same meeting; only the member sees the session. A wrong or expired binding shows no data. Reload preserves the right session and does not duplicate notes or advance the speaker. |
| 4. Shared session state | Persist the current speaker, timer anchor and notes server-side per session. Refresh/reconnect must reconcile to one authoritative state. Make host actions safe to retry; participants lacking the role cannot advance the timer. | Two authorized browsers see the same timeline after reconnect. Retry one action twice and confirm only one transition. Switching sessions never carries over the previous session's notes. |

## Release boundary

Stage 1 can be reviewed without a Google login. A local browser preview is not evidence that the private Meet installation works. Stage 2 requires an owner-approved test project and hosting. Do not connect production team data until stage 3 access controls are verified. Do not modify production OAuth settings, publish to Workspace Marketplace, or capture meeting audio as part of this RFC. Confirm who owns the test origin, Google project and eventual deployment before starting those actions. Keep RFC #1 open until its stated acceptance criteria are demonstrated.

## References

- [Official Meet add-ons quickstart and sample repositories](https://developers.google.com/workspace/meet/add-ons/guides/quickstart)
- [Test deployment, manifest and origins](https://developers.google.com/workspace/meet/add-ons/guides/deploy-add-on)
- [Canonical Stand-Up Timer](https://github.com/canonical/standup-timer) for speaker timer interaction, not Meet embedding.
- [dailystand.dev](https://github.com/nearbycoder/dailystand.dev) for asynchronous team check-in and blocker patterns, not Meet embedding.
