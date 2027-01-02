# OpenCode Infinite handoff

## Goal

Continue the OpenCode Infinite integration in this fork. Keep the integration limited to the OpenCode provider. The first release must provide manual controls. Do not add automatic quota recovery or session resume.

## Work branch

- Repository: `Lucca-Lima/openbot`
- Branch: `feature/openbot-infinite`
- Upstream project: `openbot-hub/openbot`
- Integration notes: `docs/integrations/opencode-infinite.md`
- Backend client: `src/backend/opencode-infinite-client.ts`
- Provider injection: `src/backend/provider-drivers.ts`
- Release note: `changelog.d/opencode-infinite-client.md`

## Read before editing

1. Read the root `AGENTS.md`.
2. Read `src/backend/AGENTS.md` before backend changes.
3. Read `docs/integrations/opencode-infinite.md` for the verified API contract and current state.
4. Read the relevant renderer, main-process, contracts, and remote `AGENTS.md` files before changing those areas.
5. Follow the repository's existing Effect, IPC, settings, i18n, and joined-server patterns. Do not invent a parallel architecture.

## Implemented

- A client for the loopback control API at `127.0.0.1:18130`.
- State directory and `control.token` path resolution.
- Bearer-token validation and protocol 2 health check.
- Loopback-only HTTP control URL validation.
- Proxy environment filtering. Do not forward `OPENCODE_CONFIG_CONTENT`, Auto JB values, account data, or unrelated environment variables.
- An explicit opt-in proxy bridge. Only OpenCode ACP child processes receive the stable gateway proxy at `127.0.0.1:18120`.
- Manual API methods for status, options, mode, auto-route, IP check, clear-burned, and new-IP.
- Documentation of the integration boundary and license risk.
- Persisted startup setting file and host-scoped settings UI editor for enable/path are implemented. Saving requires a host restart.

## Not implemented

- Exact active plugin-version discovery from OpenCode's effective configuration. The manager checks persisted `sidecarPath`, `INFINITE_SIDECAR`, `INFINITE_INSTALL_DIR`, the upstream install layouts, and `PATH`. Within versioned install roots it tries the newest directory by modification time first; it does not parse the active plugin entry. It can also adopt a healthy local instance.
- End-to-end verification with a real Infinite sidecar.
- Confirmed local tests, typecheck, or lint results. Team API E2E coverage has been added but not run.

## Required next steps

1. Review the upstream GPL-3.0-only terms against this repository's PolyForm Noncommercial 1.0.0 license. Do not copy upstream source or bundle its binary before a maintainer approves the distribution model.
2. `AgentService` reads `openbot-opencode-infinite-v1.json` from the database user-data directory. It starts or adopts the sidecar before provider startup when `settings.enabled` is true, and stops only an owned child after provider clients stop, escalating from `SIGTERM` to `SIGKILL` after a 1.5-second grace period if needed. Keep this order when changing shutdown.
3. If support for custom plugin installation directories is needed, resolve the configured plugin entry from OpenCode's effective config with its own supported parser. Do not guess paths from OpenBot's installation directory; keep `sidecarPath`, `INFINITE_SIDECAR`, the standard and versioned install layouts, and PATH lookup as supported fallbacks.
4. Decide whether an enabled-but-missing sidecar should fail backend initialization or degrade by disabling the proxy bridge. Current behaviour is fail-fast before providers start; the default remains disabled.
5. Validate the settings UI, Team API settings routes, and restart behaviour. The UI uses the selected host's scoped IPC/Team API path.
6. The V10 Team API runtime controls and startup settings routes use the existing `providers-v1` capability because the frozen V10 capability list is at its 256-name limit. Infinite routes reject protocol 9 requests. Protocol 10 is required; the shared provider capability alone does not prove that an older protocol 10 host implements these routes. Keep remote calls on the selected server host; never fall back to the local sidecar. The status response excludes raw options, gate URL, and control token.
7. Add validation using repository-approved checks. Root guidance restricts standalone Vitest files; do not add another unit test file. Prefer an existing E2E path when it covers a protected or core flow.
8. Update this document and `docs/integrations/opencode-infinite.md` after each meaningful stage. Keep the changelog accurate.

## Safety rules

- Do not change the default provider network path.
- Do not inject proxy variables into non-OpenCode providers or OpenCode profile-generation processes.
- Preserve inherited `NO_PROXY` values and bypass loopback.
- Never expose the control token to renderer code, logs, diagnostics, or IPC payloads.
- Never copy the full `/env` response into an ACP process.
- Never call `/stop` on a sidecar unless OpenBot started and owns that process.
- Never terminate an unknown process because it uses port 18130.
- Do not implement automatic quota recovery in this phase.
- Do not open a pull request unless the user asks.

## Suggested instruction for the next coding agent

Read the root `AGENTS.md`, `src/backend/AGENTS.md`, and the two OpenCode Infinite integration documents first. Inspect the current branch and working tree. Continue with the next incomplete step. Follow existing architecture and licensing constraints. Make focused commits on `feature/openbot-infinite`. Do not claim tests passed unless you ran them and can report the exact command and result.


### Latest progress: validated control transport
- `OpenCodeInfiniteSidecarManager` and `AgentService` expose Effect operations for status/options and manual actions.
- The V10 Team API capability routes status and manual actions to the host that runs OpenCode Infinite.
- Desktop IPC uses scoped endpoints and runtime decoders. Mode values are checked against the supported mode union.
- The status response omits raw options, the gate URL, and the control token.
- The renderer checks the existing `providers-v1` admin capability and probes the settings route.
- The web provider-admin adapter now has typed calls for Infinite status, rotate, IP check, clear burned accounts, mode selection, and auto-route control; these use the selected server's Team API request context.
- The renderer provider settings panel now exposes Infinite status, rotate, IP check, clear burned accounts, mode selection, and explicit auto-route enable/disable actions. It uses the selected server's scoped provider-admin API, requires protocol 10, and hides the integration when the host returns 404.
- English and Portuguese provider strings were added for the new controls.
- Persisted startup opt-in is implemented in `src/backend/opencode-infinite-settings.ts`; `enabled` defaults to false. The host provider settings panel can read/save the enabled flag and absolute `sidecarPath` (or use `INFINITE_SIDECAR` as fallback). Restart the host after saving.
- `scripts/team-api-routes-e2e.ts` covers the protocol 10 route gate, status redaction, admin-only access, invalid modes, and manual actions. The script has not been run.
- Typecheck, lint, UI tests, and real-sidecar validation have not been run.


### Latest progress: shutdown ordering hardening
- Commit `1429c20` snapshots active provider clients and releases profile-client tracking before shutdown begins. The normal provider-disposal result is merged into that set.
- The normal shutdown path stops the collected clients and removes only clients whose stop operations succeed. If an earlier shutdown step fails, or a client stop operation fails, the `finally` path retries the remaining captured clients before stopping the Infinite sidecar. The inherited proxy opt-in is restored in a finalizer even if sidecar shutdown fails.
- Commit `8a1035c` removes inline comments from the changed code to follow repository guidance.
- This is a source-level change only. No tests, typecheck, lint, or real-sidecar run has been performed. The manager's existing unit tests may need consolidation into an approved E2E path; root `AGENTS.md` prefers E2E coverage and restricts standalone Vitest files.

- Commit `924f61c` moves inherited proxy-environment restoration into an Effect finalizer. A sidecar-stop failure no longer skips restoration.

- Commit `0522981` removes the proxy bridge from OpenCode profile-generation ACP processes. Only normal OpenCode ACP sessions receive the Infinite proxy variables.


### Latest progress: executable lookup
- Commit `2a2d1e0` adds cross-platform PATH lookup after the persisted absolute path and `INFINITE_SIDECAR` overrides.
- Windows lookup uses `infinite-sidecar.exe`; macOS/Linux lookup uses `infinite-sidecar`. Candidates must be regular files, and Unix candidates must be executable.
- Discovery of custom OpenCode plugin package roots remains unimplemented. The default and versioned install locations are based on the upstream installer and updater scripts; no plugin cache or OpenBot application installation paths are guessed.
- No test, typecheck, lint, or real-sidecar run has been performed for this change.


### Latest progress: standard plugin install discovery
- Commits `ef2bb51` and `69f3376` add discovery of the default upstream plugin install directory between `INFINITE_SIDECAR` and PATH lookup.
- Windows: `%LOCALAPPDATA%\\Programs\\opencode-infinite-plugin\\plugin\\sidecar\\...`, with `USERPROFILE` as the base fallback used by the installer.
- Unix: `${XDG_DATA_HOME:-~/.local/share}/opencode-infinite-plugin/plugin/sidecar/...`.
- Within the plugin sidecar directory, lookup checks `bin`, `target/release`, then `target/debug`. It requires an absolute data directory and validates the executable file and Unix execute permission.
- Versioned update folders under the standard install root are searched newest first. Custom install roots can use the Unix `INFINITE_INSTALL_DIR` override; custom plugin paths still need `sidecarPath` or `INFINITE_SIDECAR`.
- No tests, typecheck, lint, or real-sidecar validation have been run.


### Latest progress: versioned plugin installs
- Commits `caf10e3` through `2581cbf` add discovery of versioned updater folders under the standard install root.
- The manager checks version directories matching `x.y.z` or `x.y.z-n`, newest modification time first, then the legacy `plugin` directory. Each is checked at `sidecar/bin`, `sidecar/target/release`, and `sidecar/target/debug`.
- This follows the upstream updater's documented `versions/<version>/plugin` registration layout. Custom install roots still require an explicit path.
- No tests, typecheck, lint, or real-sidecar validation have been run.

- Commit `0708e18` adds support for the upstream Unix updater's `INFINITE_INSTALL_DIR` install-root override. An absolute override is checked before the platform default; relative values are ignored.
- Commit `c977b3e` trims install-path environment values and uses the home-directory fallback when the platform data variable is empty.
- Commit `0723752` makes the missing-executable error name `INFINITE_INSTALL_DIR` as well as the executable-path overrides.


### Latest progress: final review pass
- Commit `640ded4` trims explicit sidecar executable overrides before validation, so accidental surrounding whitespace does not invalidate a valid path.
- The versioned install scan remains a fallback heuristic based on directory modification time. It does not read OpenCode's effective plugin configuration and cannot prove which version is active.
- Removed the three standalone backend Vitest files because root `AGENTS.md` does not permit standalone Vitest files for this feature. The existing Team API E2E coverage remains in `scripts/team-api-routes-e2e.ts` and has not been run.
- No typecheck, lint, E2E run, or real-sidecar validation has been performed.
- Commit `db0af45` rejects relative sidecar executable paths in the host-side Team API settings parser. Commit `a2cb10c` adds valid absolute-path and invalid relative-path cases to the existing Team API E2E script. The script has not been run.


### Latest progress: automatic discovery enablement
- Commit `82d1286` removes the unnecessary requirement for `sidecarPath` or `INFINITE_SIDECAR` when enabling the integration. The manager can now use its existing install-root and PATH discovery.
- If `INFINITE_SIDECAR` is set and no explicit `sidecarPath` is saved, the service rejects a relative value before writing settings. If discovery finds no executable, host startup still fails with the manager's actionable error.
- This fixes a mismatch between the settings save path and the documented discovery order. No runtime test has been run.


- Commit `82d1286` also allows enablement without an explicit binary path when standard install discovery or `PATH` can find the sidecar. A configured relative `INFINITE_SIDECAR` is rejected if it would be used. This path has not been runtime-tested.

### Latest security review
- Commit `2dad7d7` makes the authenticated control client reject HTTP redirects. The control API is restricted to loopback HTTP, and redirects are not needed by the sidecar contract; rejecting them prevents the client from following an unexpected redirect away from the configured endpoint.
- Commit `2e0965d` treats an empty `INFINITE_STATE_DIR` as unset and uses the platform default state directory.
- Neither change has been runtime-tested. No E2E, typecheck, or lint run has been performed.
