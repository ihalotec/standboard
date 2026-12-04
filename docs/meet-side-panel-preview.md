# StandBoard in Google Meet: synthetic preview

Partial implementation of [RFC #1](https://github.com/ihalotec/standboard/issues/1).
Meet continues to own video and audio. This narrow side panel connects to the
Meet host through Google's documented JavaScript SDK, pinned to 1.1.0. It does
not open the main stage or start a shared Google activity. The existing StandBoard
Join button and standalone workflow are unchanged.

## Run without a Google account

Run the app using its existing development command and open
`/meet-side-panel.html` directly. Confirm the status says standalone preview.
Select and explicitly confirm one of two fictional team sessions. Advance a
speaker, start the local 90-second timer and type a fictional note. Choosing another session without confirming leaves the current note and timer
intact. Only confirming a different session clears both; refreshing starts unbound. This is
intentional for the preview. The panel makes no StandBoard workspace API calls,
has no real records or media access, and saves nothing to local/session storage.
It does not synchronize across participants.

Run `npm test` for synthetic fixture, timer and SDK wrapper tests. A Vite build
should copy the three static files from `public/` to the output directory.

## Private Meet smoke test (not yet run)

Only an authorized owner should do this, on a dedicated private Google Cloud
test project and an approved isolated HTTPS test origin without real workspace
data. Do not use production credentials, modify production OAuth, publish in
Marketplace, or record/transcribe any Meet participants.

Use Google's [SDK quickstart](https://developers.google.com/workspace/meet/add-ons/guides/quickstart)
and [HTTP deployment/test installation guide](https://developers.google.com/workspace/meet/add-ons/guides/deploy-add-on).
Enable the Google Workspace Marketplace SDK and Google Workspace add-ons API in
the test project. An example HTTP manifest (replace placeholders at deployment;
the public numeric project number is not a credential):

```json
{
  "addOns": {
    "common": {
      "name": "StandBoard test",
      "logoUrl": "https://preview.example.test/approved-logo.png"
    },
    "meet": {
      "web": {
        "sidePanelUrl": "https://preview.example.test/meet-side-panel.html?projectNumber=YOUR_NUMERIC_PROJECT_NUMBER",
        "supportsScreenSharing": false,
        "addOnOrigins": ["https://preview.example.test"],
        "logoUrl": "https://preview.example.test/approved-logo.png"
      }
    }
  }
}
```

1. Verify the preview host serves the HTML, CSS and module with the right MIME
   types. Verify its framing policy allows the intended Google Meet embed for
   this page, not a blanket relaxation of the main app's policy.
2. Use the HTTP deployment's private **Install** test flow. In an actual test
   Meet, choose StandBoard in the add-ons side panel. Confirm the status says
   connected next to the normal Meet video. Keep the usual meeting controls.
3. Select a fixture and verify controls at narrow width; reload to confirm
   intentional unbound state. Remove the project number or simulate unavailable
   SDK in a non-production test and verify the clear status and manual link.
4. Verify the existing StandBoard Join flow still opens Meet in a new tab.

## Behind the boundary

A successful Meet SDK handshake is **not** StandBoard sign-in or team
authorization. Do not connect this preview to workspace data until a separate,
server-side authorization design can enforce team membership and a verified
session binding on every read/write. Shared speaker state, persistent notes
and reload restoration within the correct session, invitations, and a real
authorized/non-member test all remain open. The preview neither fulfills nor
closes RFC #1.
