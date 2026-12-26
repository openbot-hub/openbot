### Fixed

- `/start` in a linked Telegram chat now reaches the agent like any other message: send `/start` with the bot's name in
  a group, or `/start` alone in a direct chat. Before, OpenBot ignored it, so you got no answer and the message was
  missing from the history.
