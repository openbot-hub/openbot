Adds an authenticated OpenCode Infinite control client, state-directory and token-path resolution, proxy-environment filtering, and an opt-in bridge for OpenCode ACP child processes. Adds a sidecar lifecycle manager and wires it into `AgentService`: when `openbot-opencode-infinite-v1.json` in the OpenBot user-data directory has `settings.enabled=true`, OpenBot adopts a healthy instance or starts the executable configured by `settings.sidecarPath` (or `INFINITE_SIDECAR`, `INFINITE_INSTALL_DIR`, the standard/versioned plugin install, then a platform-specific executable on `PATH`) before provider startup, then stops only a child it owns after provider clients shut down. Invalid or missing settings fail closed. The host-scoped UI editor for the persisted enable/path values is available and requires a host restart after saving.

Adds protocol-10-gated Team API routes for host-side status and manual controls, scoped desktop IPC endpoints, strict runtime decoders, and E2E coverage in `scripts/team-api-routes-e2e.ts`. The status response excludes raw options, the gate URL, and the control token. The routes reuse the existing `providers-v1` capability because V10's released capability list is full; the renderer probes route availability and hides the integration when the host returns 404. The web provider-admin adapter exposes selected-server Team API calls, and the server provider settings panel now exposes status, rotate, IP check, clear blocked accounts, mode selection, and auto-route controls. English and Portuguese labels were added. Persisted startup opt-in is implemented with a host-scoped settings editor for enablement and the absolute sidecar executable path. Saving requires a host restart. The E2E script, typecheck, lint, UI tests, and real-sidecar validation have not been run. The host-side Team API settings parser also rejects relative sidecar executable paths before saving. The existing E2E script includes valid absolute-path and invalid relative-path cases, but remains unrun.

Adds host-scoped IPC and additive Team API V10 routes to read and save the persisted startup settings. The provider settings panel exposes the enable toggle and sidecar path field for the selected host. Invalid relative executable paths are rejected.
The startup settings routes use the existing `providers-v1` capability. Protocol 9 peers receive 404 for Infinite routes. The renderer probes the settings route and hides the integration on hosts that do not implement it.

The sidecar manager now resolves the executable in this order: persisted absolute `sidecarPath`, absolute `INFINITE_SIDECAR`, absolute `INFINITE_INSTALL_DIR`, the standard and versioned plugin install directories, then `PATH` (`infinite-sidecar.exe` on Windows; `infinite-sidecar` on macOS/Linux). It validates regular-file status and Unix execute permission. It does not guess plugin-cache or application installation paths. Automatic discovery of arbitrary OpenCode plugin config entries remains unimplemented. This change has not been validated by tests or a real sidecar run.


The sidecar manager also checks the upstream installer’s standard plugin directory before PATH lookup: `%LOCALAPPDATA%\\Programs\\opencode-infinite-plugin\\plugin` on Windows and `${XDG_DATA_HOME:-~/.local/share}/opencode-infinite-plugin/plugin` on Unix. It checks the plugin's `sidecar/bin`, `sidecar/target/release`, and `sidecar/target/debug` paths. Versioned update directories under the standard install root are searched newest first. Custom install roots can use `INFINITE_INSTALL_DIR` where the Unix updater supports it; custom plugin-entry paths still require `sidecarPath` or `INFINITE_SIDECAR`. No validation has been run for this change.

An absolute `INFINITE_INSTALL_DIR` is also checked before the default plugin install root, matching the Unix updater's custom install-root override. Relative values are ignored. Custom plugin-entry paths still use the explicit executable override.

The versioned updater folders are checked newest first, followed by the legacy plugin directory. Empty install-path environment values are treated as unset, and non-absolute install roots are ignored. This change has not been validated by tests or a real sidecar run.


Explicit sidecar executable overrides are trimmed before path validation. The versioned install lookup is documented as a modification-time heuristic, not an exact active-plugin selection. Standalone backend Vitest files were removed to follow the repository test policy; the existing Team API E2E coverage remains unrun.

The host-side Team API settings parser rejects relative sidecar executable paths before saving. The existing Team API E2E script now covers valid absolute paths and rejection of relative paths; the script has not been run.


Enabling the integration no longer requires an explicit executable path when the sidecar can be discovered from the standard or versioned install root, `INFINITE_INSTALL_DIR`, or `PATH`. A relative `INFINITE_SIDECAR` override is rejected when it would be used. This change has not been run through the E2E suite or a real sidecar.


The settings save operation now permits automatic executable discovery. It rejects a relative `INFINITE_SIDECAR` only when that override would be used, rather than requiring an explicit executable path for all installations. Runtime validation remains outstanding.

The authenticated loopback control client rejects HTTP redirects, keeping control requests on the configured local API endpoint. This has not been runtime-tested.


The V10 route gate now rejects Infinite routes from protocol 9 peers. The feature uses the existing provider-admin capability because V10's released capability list cannot grow beyond 256 entries. The server settings UI checks route availability and hides the feature on hosts that return 404. The settings capability gate uses the exported protocol constant.