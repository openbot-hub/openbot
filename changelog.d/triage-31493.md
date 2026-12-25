### Fixed

- When OpenBot starts or refreshes providers, it no longer runs a provider CLI that a version
  manager (mise, Volta or aqua) starts, unless that provider connected before or an agent uses it.
  Such a CLI can download or update programs each time it runs. When OpenBot has no copy of its own
  for that provider, Providers shows a message. To start your copy, turn the provider off and on
  again. After this update, OpenBot still runs these CLIs until each one tells it one time whether you
  use it.
