# RFC #8: AI moderator room prototype

After running the normal Standboard development server, open `/labs/ai-moderator`.
Choose a synthetic participant, check separate moderator/transcript permissions,
and send a sample. Switch back to Ayu to advance the queue, pause or take over.
The transcript is in memory and uses synthetic sequence timestamps. No microphone,
real room, external connection, persisted transcript or production credentials
are used. The identity picker is a test fixture, not authentication. Existing
Meet and interview flows are unchanged.

Run the provider-free behavior suite with
`node --test src/features/moderator/moderatorRoom.test.mjs`.

## Next slice (not connected)
1. Authenticate and authorize every room join on the server, and issue a short-lived
   LiveKit room-specific token only after membership checks. Browsers publish
   their microphone only after explicit consent, never through the simulation route.
2. Run exactly one moderator worker per room, selected by the server. Forward
   only the active opted-in speaker track to Gemini Live; never send room output
   back into the moderator input. Keep group audio and manual host controls
   available during model disconnects.
3. Authorize transcription separately and bind each opted-in track to its
   server-known identity and time. Deduplicate segments across reconnects; keep
   raw audio out of storage. Request explicit approval before persistence.
4. Verify with three real browsers in a private test room: cross-client audio,
   moderator playback, overlap labeling, opt-outs, host takeover, and rejoin.
