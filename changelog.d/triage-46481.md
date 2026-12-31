### Fixed

- Keep `NO_REPLY` out of the "Working on it…" message in WhatsApp "Message yourself", Slack, Telegram
  and Discord. Before, when an agent wrote `NO_REPLY` or `[[no-update]]` while it worked, that text
  and the note before it could show in the chat until the agent finished.
