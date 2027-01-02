# OpenCode Infinite integration

## Status

This document records the current integration state. The proxy bridge and sidecar lifecycle are opt-in through the persisted `openbot-opencode-infinite-v1.json` setting in the OpenBot user-data directory.

## Scope of the first phase

- Support the OpenCode provider only.
- Keep OpenBot's ACP process and OpenCode configuration ownership unchanged.
- Use one sidecar/gateway per OpenBot backend, not one per ACP agent.
- Inject the gateway proxy environment only into normal OpenCode ACP session processes.
- Keep route changes behind a stable local gateway so existing ACP processes do not need to be restarted.
- Expose manual connection controls first. Automatic free-limit recovery and session resume are out of scope.

## Compatibility constraints

1. Never replace or merge the sidecar's full environment response into an ACP process. In particular, preserve OpenBot's `OPENCODE_CONFIG_CONTENT`, plugin URLs, account keys, and agent-specific environment.
2. Preserve existing proxy variables unless the integration is explicitly enabled.
3. Preserve localhost and internal destinations in `NO_PROXY`; do not route OpenBot's local services through the external proxy.
4. The sidecar is a singleton because it owns fixed local ports and shared routing state.
5. The sidecar control token must remain local and must not be logged or exposed to the renderer.
6. Do not start the sidecar or change network routing by default until the user enables the integration.
7. Do not implement automatic quota recovery in this phase. OpenBot remains responsible for its own usage-limit events.

## Confirmed sidecar contract (plugin source)

The upstream plugin documents the control API at `127.0.0.1:18130`; all requests require `Authorization: Bearer <token>`. The sidecar creates a 64-character lowercase-hex `control.token` in its state directory.

- `GET /status`: status, including mode, active route, proxy, exit IP, rotating/recovering flags, gate/control addresses and `controlProtocol`.
- `GET /env`: proxy environment plus Auto JB/OpenCode configuration. OpenBot must filter this response and must never copy `OPENCODE_CONFIG_CONTENT` or Auto JB variables.
- `POST /mode?mode=AUTO|WARP|TOR|PROXY|SOCKS|MULLVAD|WINDSCRIBE|PSIPHON|LANTERN|URNETWORK|NONE`: select a route.
- `POST /new-ip`: request a new exit.
- `POST /stop`: stop helper processes and the sidecar.

Windows state defaults to `%APPDATA%\\opencode-infinite-plugin`; Unix uses `$XDG_CONFIG_HOME/opencode-infinite-plugin` or `$HOME/.config/opencode-infinite-plugin`. `INFINITE_STATE_DIR` overrides the state directory. The plugin's sidecar binary is named `infinite-sidecar.exe` on Windows and `infinite-sidecar` elsewhere.

Versioned plugin directories are tried newest by modification time first. This is a fallback heuristic, not an exact active-version check: OpenBot does not parse the effective OpenCode plugin configuration. Set `sidecarPath` or `INFINITE_SIDECAR` when more than one installation makes the selected binary ambiguous.

The sidecar is started with no arguments by the plugin. The plugin source owns process adoption/startup, readiness polling, and cleanup. OpenBot must not kill an arbitrary process holding port 18130; it must verify the authenticated status and protocol marker before adopting it.

The plugin's server hook also owns automatic free-limit retry and session resume. OpenBot will not invoke `/request-limit-recovery` or duplicate that watcher in this phase.

Source contract: OpenCode Infinite `plugin/README.md`, `plugin/src/sidecar.ts`, and `plugin/src/control.ts`.

## OpenBot integration points

The OpenCode provider driver already creates ACP clients with an `extraEnv` callback. The integration reads its opt-in setting from `openbot-opencode-infinite-v1.json` in OpenBot's user-data directory. Set `enabled` to `true`; `sidecarPath` is optional when the executable can be discovered automatically. Restart OpenBot after saving. If `sidecarPath` is `null`, the manager checks `INFINITE_SIDECAR`, then an absolute `INFINITE_INSTALL_DIR`, then the standard OpenCode Infinite plugin install (`%LOCALAPPDATA%\\Programs\\opencode-infinite-plugin` on Windows or `${XDG_DATA_HOME:-~/.local/share}/opencode-infinite-plugin` on Unix), then the host `PATH`. Only normal OpenCode ACP sessions receive HTTP(S)/ALL proxy values targeting `127.0.0.1:18120`; OpenCode profile generation and non-OpenCode providers are untouched. Existing `NO_PROXY` entries are preserved and loopback is always bypassed.

Example file content:

```json
{
  "version": 1,
  "settings": {
    "enabled": true,
    "sidecarPath": "C:\\path\\to\\infinite-sidecar.exe"
  }
}
```

When enabled, `AgentService.initialize` starts or adopts the sidecar before provider startup. On shutdown, OpenBot snapshots active provider and profile clients. The normal path stops them before releasing the sidecar and retains any clients whose stop operation fails. The `finally` path retries those clients, as well as clients captured before an earlier shutdown failure, before sidecar cleanup. The manager sends `SIGTERM` only to the child process it spawned; if it remains alive after 1.5 seconds, it escalates to `SIGKILL`. An adopted sidecar is left running, and the escalation timer is cancelled when the owned child exits. If startup cannot produce a healthy protocol-2 sidecar, initialization fails before providers start. The settings panel exposes runtime controls and a host-scoped editor for the persisted enable flag and executable path. Saving startup settings requires a host restart. The host-side Team API rejects relative sidecar executable paths before saving.

## Validation plan

1. Add validation for proxy environment filtering, `NO_PROXY` preservation, Windows casing, token authentication, and protocol compatibility through an approved repository check or E2E path.
2. Test sidecar discovery, readiness, token handling, and clean shutdown on Windows.
3. Verify that only OpenCode ACP children receive the gateway proxy variables.
4. Verify that OpenBot's generated `OPENCODE_CONFIG_CONTENT` and plugin URLs remain unchanged.
5. With an ACP process already running, rotate the gateway route and verify that the process continues using the new route.
6. Verify that disabling the integration restores the original environment and direct behaviour.
7. Run `scripts/team-api-routes-e2e.ts` and focused IPC/renderer checks when a local worktree is available.


## Control client surface

The backend client now exposes authenticated, loopback-only calls for reading and updating
sidecar options, checking the current IP, clearing burned entries, changing routing mode,
toggling automatic routing, and requesting a new IP. Option updates are sent as JSON.
These methods support the OpenBot settings panel. The lifecycle manager
is already wired into `AgentService`: it starts or adopts the sidecar before provider startup
when the opt-in flag is enabled, and stops only a child it owns after provider clients stop.


## Current implementation state

- `src/backend/opencode-infinite-client.ts` resolves the state directory and token path, validates loopback control URLs, authenticates local API requests, checks protocol version 2, filters proxy variables, and exposes manual control methods.
- `src/backend/provider-drivers.ts` injects the opt-in proxy environment into OpenCode ACP sessions only.
- The client exposes status, options read/update, IP check, clear-burned, auto-route, mode selection, and new-IP operations.
- `src/backend/opencode-infinite-sidecar-manager.ts` adopts a healthy protocol-2 sidecar or starts the executable from `sidecarPath`, `INFINITE_SIDECAR`, `INFINITE_INSTALL_DIR`, the standard plugin install, or the host `PATH` in that order; it never kills unknown processes.
- `AgentService` starts the manager before provider startup. Shutdown captures active provider/profile clients and attempts to stop them before sidecar cleanup, including when an earlier shutdown operation fails.
- Desktop IPC endpoints validate renderer inputs. Joined-server requests use the existing `providers-v1` capability because the frozen V10 capability list is at its 256-name limit. Infinite routes reject protocol 9 requests; protocol 10 is required.
- The renderer checks the existing `providers-v1` admin capability and probes the settings route. It hides the integration when the selected host returns 404.
- The web provider-admin adapter now exposes typed Team API calls for Infinite status, rotate, IP check, clear burned accounts, mode selection, and auto-route control, scoped to the selected remote server.
- The renderer settings panel reads and saves the persisted enable flag and absolute executable path through scoped IPC and additive Team API routes. Runtime controls and startup settings share the existing `providers-v1` capability. The route itself requires protocol 10; protocol 9 peers receive 404. The client must not treat the shared provider capability as proof that an older protocol peer implements Infinite routes. Changes take effect after the host restarts.
- Do not claim that tests pass. No local test or typecheck run has been confirmed for this branch.

## License and distribution

The OpenBot repository uses PolyForm Noncommercial 1.0.0. The upstream OpenCode Infinite plugin declares GPL-3.0-only. Do not copy upstream source or bundle its sidecar into OpenBot until maintainers review the license compatibility and distribution terms. Prefer an explicit integration with a separately installed sidecar while this review is open.


## Sidecar manager groundwork

`src/backend/opencode-infinite-sidecar-manager.ts` adds a small lifecycle boundary:

- It adopts an already-running sidecar only after the client validates the bearer token and protocol 2 status.
- It prefers the configured `sidecarPath`, then `INFINITE_SIDECAR`, then `INFINITE_INSTALL_DIR`, then the standard plugin install layout, then a platform-specific executable name on `PATH`.
- It records the child process it spawned and only terminates that exact child.
- It never probes a listener PID, kills a process by port, or calls the sidecar's global `/stop` endpoint.
- It shares concurrent start calls and waits up to 20 seconds for readiness.
- Public lifecycle operations return Effect values and can be composed into the backend's managed runtime.

The manager is constructed by `AgentService` only when the persisted `enabled` flag is true. The executable path is optional when the sidecar can be found through the documented install roots or `PATH`. Startup is awaited before provider startup, and shutdown happens after provider clients stop. The default remains no sidecar startup. Manual operations are exposed through validated IPC and the V10 host route. The provider settings panel exposes status, IP rotation/check, clearing blocked accounts, routing-mode selection, and explicit auto-route on/off actions when the selected server advertises the capability and the user can administer it. Automatic discovery of arbitrary OpenCode plugin entries is not implemented. OpenBot checks the upstream installer's standard and versioned directories; custom plugin roots require an explicit executable path.

Upstream reference: `plugin/src/sidecar.ts` resolves `INFINITE_SIDECAR`, then package-relative `sidecar/bin`, `sidecar/target/release`, and `sidecar/target/debug` paths. OpenBot supports explicit executable overrides, the documented standard and versioned plugin install layouts, the Unix `INFINITE_INSTALL_DIR` override, and a standard `PATH` lookup. It does not parse arbitrary OpenCode config files or scan custom install directories; use `sidecarPath` or `INFINITE_SIDECAR` for those installations.


The sidecar manager exposes authenticated Effect operations for status/options and manual actions. `AgentService`, desktop IPC, and the V10 Team API expose the supported controls. The IPC and host route return only the status fields needed by the UI; the raw options object, gate URL, and control token are not sent to the renderer. The provider settings panel is wired to the server-scoped provider-admin API. A persisted opt-in setting is now read from the OpenBot user-data file. The renderer can edit `enabled` and `sidecarPath`; restart the host after saving.


## Shutdown hardening update

The shutdown path now snapshots active provider clients and releases profile-client tracking before other shutdown work begins. It adds clients returned by provider disposal, stops the combined set in the normal path, and clears the fallback set only after those stop attempts. If an earlier shutdown step fails, the `finally` path retries stopping the captured clients before stopping the owned sidecar. The inherited proxy opt-in is restored in a finalizer even if sidecar shutdown fails. This preserves the proxy for ACP clients until cleanup has been attempted.

The change is committed on `feature/openbot-infinite` as `1429c20`. Follow-up documentation and repository-style cleanup are in `1f57e65` and `8a1035c`. No tests, typecheck, lint, or real-sidecar validation have been run.


Sidecar-stop failure handling: the environment restoration now runs in an Effect finalizer, so a failed sidecar stop cannot leave the process-wide proxy opt-in changed.


Profile-generation isolation: OpenCode profile-generation ACP processes do not receive the Infinite proxy variables. The proxy bridge is limited to normal OpenCode ACP sessions.


### Cross-platform executable lookup

The sidecar manager resolves the executable in this order: persisted absolute `sidecarPath`, absolute `INFINITE_SIDECAR`, absolute `INFINITE_INSTALL_DIR`, the platform-default plugin install directory, then the host `PATH`. The manager also checks an absolute `INFINITE_INSTALL_DIR` root before the platform default. The standard install directory follows the upstream installer: `%LOCALAPPDATA%\\Programs\\opencode-infinite-plugin\\plugin` on Windows, or `${XDG_DATA_HOME:-~/.local/share}/opencode-infinite-plugin/plugin` on Unix. Within it, OpenBot checks versioned update folders newest first, then the legacy `plugin` folder. Each plugin folder is checked at `sidecar/bin`, `sidecar/target/release`, and `sidecar/target/debug`. PATH lookup uses `infinite-sidecar.exe` on Windows and `infinite-sidecar` on macOS/Linux. Every candidate must be a regular file; Unix candidates must also pass the executable access check. The manager does not guess OpenCode or OpenBot installation directories and does not search arbitrary plugin cache folders. A missing candidate produces an actionable error that names the executable-path overrides.


The default plugin install layout is based on the upstream `plugin/install-release.ps1` and `plugin/install.sh` scripts. Versioned folders created by the upstream updater are checked under the standard install root. A custom install root can be supplied through `INFINITE_INSTALL_DIR` where the upstream updater supports it. A custom plugin path still requires the absolute executable path in OpenBot or `INFINITE_SIDECAR`.
