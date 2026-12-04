# RFC #8: Conference media-worker contract

This branch adds only backend-neutral policy, not an Express or Elysia route.
Do not name it a connected LiveKit or Gemini implementation before a private
multi-client test.

- The room service authenticates each membership and host control, maps media
  tracks to identities, and owns explicit separate moderator/transcript consent.
  Never accept a browser-supplied role, track owner, or proof of consent as truth.
- One registry manages one active moderator session per room in a single worker.
  Multi-worker pilots need room affinity or an external lease, not overlapping
  room workers. Disconnecting one speaker does not stop an occupied room; clear
  the old turn and let the host select the next participant. Stop the moderator
  when the host turns it off, the room expires, or the last participant leaves.
- A LiveKit media adapter subscribes to verified microphone tracks. Convert only
  allowed input to 16 kHz mono PCM16 and send it to Gemini. Send model output
  on a dedicated moderator track; never subscribe to that output as model input.
  Stamp queued model output with its originating turn generation. If a provider
  cannot guarantee that, drop pending audio on turn change and delay accepting new
  audio until cancellation is acknowledged. A pause/takeover drops stale output.
- Transcription uses per-speaker tracks separately from moderator input; present
  overlapping transcript lines with stable speaker IDs and time ranges. Preserve
  current in-memory history for authorized rejoin only; do not rely on LiveKit text
  streams replaying previous messages. Do not record raw audio. Do not enable
  provider access without visible consent.

Verify with `node --test src/moderatorBridge/policy.test.mjs`. Then run a private
three-browser test with A leaving mid-turn, host advancing to B, and A rejoining:
one moderator track, remaining participants stay connected, no stale AI audio,
and correct transcript attribution. Provider secrets, live audio and deployment
are not part of this policy branch.

References: [LiveKit agent sessions](https://docs.livekit.io/agents/logic/sessions/),
[Gemini Live capabilities](https://aistudio.google.com/docs/live-api/capabilities),
and [LiveKit text stream replay behavior](https://docs.livekit.io/transport/data/text-streams/#no-message-persistence).
