### Fixed

- Search finds names with accented letters when you type them with plain letters: `lukasz` finds "Łukasz" and `cafe` finds "Café". This works in the global search and in the lists that open with `@` and `$` in the message box. Before, the agent, channel, routine or file looked missing. For files on a joined server, the server must also be on the new version.
- Message search finds words that start with a capital letter outside A to Z, such as "Łukasz", "Über" or "Москва". Before, it did not find them, even with the exact spelling. On a joined server, the server must also be on the new version.
