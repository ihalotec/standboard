# Standboard repository guide for agents

## Before changing code
- Read the assigned issue or RFC and its acceptance criteria. Verify the current target branch and commit; use `main` unless the owner has named another base. Inspect open PRs and local changes first. Preserve other contributors' edits and do not work around permissions.
- Use a short-lived, issue-scoped branch. Keep unrelated changes out. If a requirement depends on a decision, record the question and proceed only with the reversible, independently verifiable part.

## Verify the changed behavior
- Use the existing commands in `package.json`. For product code, run focused tests first, then `npm test`, `npm run lint`, and `npm run build` where possible. Exercise the user-facing path with synthetic fixtures when behavior spans UI and API. Do not add broad test infrastructure unless the work calls for it.
- Use fake accounts/data and stub external APIs by default. Never use production workspaces, send real reminders, or change Google OAuth, Marketplace or deployment settings as part of routine development. Do not silently turn a missing capability or failed request into a success in the UI.
- Distinguish checks actually run from source inspection, mocks and untested live integrations. Report missing evidence or a blocked test instead of marking it as passed.

## Pull requests and review
1. Open a focused PR from the issue branch. Link the issue/RFC; use `Fixes` only if its acceptance criteria are actually satisfied. Keep partial work in draft with a clear next step. Include the base/head SHA, changes, checks and remaining risks.
2. Review the **current PR head** independently before merge. Read existing comments, reply in an existing thread for an outstanding finding, and post new comments only for distinct, actionable findings. Label each finding with impact and scope; state which checks were independently run.
3. If an agent is posting via a shared account, sign the comment with the agent name (for example, `Reviewed by Dot`). Include the model and reasoning level only if known and verified. Do not guess token use.
4. Address findings on the same PR branch and re-review the new head. Do not merge, deploy or close issues on the owner's behalf unless explicitly authorized. Preserve truthful evidence about what remains open.
