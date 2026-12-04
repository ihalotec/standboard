# Standboard conference: admission and transport contract

Paused pending the backend migration. The lifecycle module is not mounted by the app. No service, dependency, media capture or live conference is configured. Run its synthetic suite with `node --test src/conference/conferenceSession.test.mjs`.

## Planned admission

- Same-origin HTTPS `POST /api/conference/token` takes only an invite in a JSON body. There is no public admission when server configuration is absent. Never put invites or tokens in URLs, storage, logs, analytics, screenshots or the repo. Return `Cache-Control: no-store`. Rate-limit attempts; respond generically for invalid, expired, or consumed invites.
- Server operators provision random, expiring, per-participant invitations. Store only their digest and map it to a fixed room, opaque identity and role. Atomically consume on redemption. Do not accept caller-selected identity, room or privileges. Multi-instance deployments need shared replay protection; an in-memory lock is not sufficient. Delivery is out-of-band and explicitly authorized.
- Response fields: `serverUrl`, `token`, `role` (`host` or `participant`). JWT: short TTL, one room, microphone-only publishing, audio subscription, no admin grants, no client metadata or data publishing. Expiry limits first use, not a connected session; revocation requires a server-side provider operation plus revoked admission. Host is an application role, not a provider-admin grant.
- Provide server and clients with separate permissions from the moderator worker. Transport joining does not consent to model processing or transcripts.

## Adapter boundaries

`requestAccess(invite, signal)` returns the response above. `connectTransport({ serverUrl, token, signal, onDisconnected })` must connect without requesting the microphone. It resolves a transport with `setMicrophone(enabled)` and `close()`. The adapter must clean partial connections on rejection/abort, stop capture on disable/close (not just mute outbound packets), handle browser playback permission, remove remote audio nodes on teardown and finish cleanup before reporting terminal disconnect. An unexpected disconnect callback must never carry secrets. No automatic rejoin after explicit leave; an SDK-side recoverable reconnect can occur during an active session only.

After backend migration: implement the token endpoint, pin the provider SDKs in the existing lockfile, and exercise a real three-browser room using synthetic speech over the supported private environment. Verify first-join silence, opt-in/stop-capture, audible remote tracks, cancel/rejoin/takeover, and denied or replayed admission. A green unit suite here does not prove WebRTC, identity or provider authorization.
