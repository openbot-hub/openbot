# Internal mode for the OpenBot fork

This plan defines the required behavior and checks. Record test results separately for each revision.

## Select the mode at startup

Use one runtime environment variable, `OPENBOT_CLOUD_ENABLED`. Compare the value with the exact
string `true`. Do not trim it or change its case. Restart the app and host after a change.

| Value | Required behavior |
| --- | --- |
| `true` | Keep upstream behavior, including user preferences and access checks. |
| Unset or any other value, including empty, `false`, `1`, `TRUE` and ` true ` | Use internal mode. |

Read the flag in one shared helper at each trusted process entry point. Pass the result to the UI
as a read-only capability. Each host must enforce its own policy. A client cannot enable a host service.
Keep the same build for both modes. Do not add a database setting or a flag per service.

## First change: automatic requests

Trace desktop and server startup from process launch through window creation and session restore.
Check renderer effects, workers and delayed jobs. In internal mode, prevent all automatic startup
requests to OpenBot APIs. Include the remote plugin catalog, automatic update checks and downloads,
and analytics initialization and event delivery. Skip the work before a request or timer starts.
Check retries, reconnects, wake and shutdown for deferred requests. Keep local plugins available.

Internal mode still permits network access for configured providers and self-hosted services.
If a feature requires OpenBot authentication, defer it until an explicit action or report that it
is unavailable. Never assume a user is signed in or has a paid entitlement.

## Future changes: hide and disable each service

Make one small, reversible change per row. Keep the upstream implementation and use the same flag.

| Service | Hide in internal mode | Prevent at the service boundary |
| --- | --- | --- |
| OpenBot hosted servers | Offers, creation and management actions | Discovery, provisioning, automatic connections, status checks and management requests |
| OpenBot credits | Balances, purchases and models that use credits, including media | Balance refresh, credit holds, charges and `/v1/media/*` requests, including uploads |
| OpenBot subscriptions and billing | Plan status, upgrade prompts, checkout and billing links | Plan refresh, checkout, billing portal sessions and subscription changes |

For each row:

1. Trace native menus, settings, onboarding, shortcuts, deep links and workflow editors to their
   handlers. Hide the actions and stop related data loads in each affected client.
2. Check local and remote IPC in `src/main/ipc/` and host routes in `src/main/team-api/`.
   Enforce the decision in the shared service before network access or a change to user data.
   Return a compatible unavailable result for direct calls. Preserve released Team API contracts,
   sender checks, authentication, permissions and license checks.
3. Check background jobs and saved, scheduled and resumed workflows. Stop a disabled step before
   it sends input or spends credits. Explain why it cannot run. Never switch providers automatically.
4. Keep saved servers, credentials, workflows and history intact. Keep local and self-hosted servers,
   direct provider keys and provider subscriptions available. Preserve licenses and notices.
   Avoid unrelated edits, migrations and copies of upstream files.

## Acceptance matrix

Use isolated test profiles, one new and one with saved state. Capture request attempts from main,
renderer and host before launch. Include failed attempts. Use test endpoints for paid actions.
Store redacted results in `.openbot-build/`. Mark future rows pending until each change ships.

| Check | Internal mode | Exact `true` |
| --- | --- | --- |
| Cold start, restart, wake and reconnect | No automatic OpenBot API attempts, including catalog, updates and analytics | Match upstream with the same settings and profile state |
| Local plugin, self-hosted server and provider subscription | Usable with valid credentials; unauthorized access denied | Same checks pass |
| Future: menus, direct IPC and Team API calls for each row | Actions hidden; direct calls unavailable with no service request | Upstream visibility and access rules apply |
| Future: background refresh and saved media workflow | No blocked request, upload, hold or charge; saved step intact | Authorized test workflow follows upstream behavior |
| Restart with `true`, then unset the flag and restart | Internal restrictions return; saved data remains | Upstream actions return for eligible users without a rebuild |

## Before and after upstream updates

**Before:** Follow [FORK.md](FORK.md) for backup and branch preparation. Record the fork and
upstream revisions. Run the applicable rows in both modes. Review the incoming diff for new API
clients, startup hooks, timers, menus, routes and workflow processors.

**After the merge, before commit:** Check each new entry point and resolve conflicts at the
smallest shared service boundary. Repeat the same checks with fresh copies of the test profiles.
Compare `true` with the new upstream revision. Record the service, entry points, results and any
untested paths in the update PR. Stop the update if an implemented restriction or preserved flow fails.
