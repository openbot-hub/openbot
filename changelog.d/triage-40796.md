### Fixed

- When an agent decides not to answer a message in WhatsApp, Telegram, Slack or Discord, the other person
  no longer gets `NO_REPLY` and a warning from the provider, for example from Hermes. Before, OpenBot
  posted both in the chat. The agent's chat in OpenBot still shows them. A joined server must be on this
  version.
