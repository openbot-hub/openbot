### Fixed

- With GitHub connected, providers start again when an agent opened OpenBot. Before, each such start made a Git setting
  larger, until macOS or Linux refused to start most providers.
- When the computer cannot start a provider, OpenBot says so and tells you what to do. Before, the provider could show
  a technical error such as "spawn E2BIG", or ask you to sign in again.
