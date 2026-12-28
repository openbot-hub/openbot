### Fixed

- When OpenBot restarts, for example for an update, an agent now hears which background work stopped. After a restart of 30 minutes or less, the agent continues by itself in its main chat: it tells you what stopped and starts again only the work that you still need. After a longer stop, or in a thread, it hears about it with your next message. On a server, this includes programs that the agent left running with `nohup` or `setsid`, such as a script that waits for a result. On a joined server, the server must be on the new version.
