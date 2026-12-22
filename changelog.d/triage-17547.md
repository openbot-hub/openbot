### Fixed

- When an agent reads a connected WhatsApp, Telegram, Slack or Discord chat, it now gets long messages in full, up to 16,000 characters, or fewer when a page of the chat is full. Before, it got only the first 2,000 characters, so a summary of the chat could miss text. A longer message keeps its start and its end, with a note that says how much text is left out.
- When older messages of a chat do not fit in one read, the agent now gets a note that tells it where to continue. Before, some messages sent in the same second as the oldest message shown were lost, and no later read showed them. Each read now also stays small enough for the agent's provider to pass on whole, also for chats in languages such as Russian.
