### Fixed

- When ChatGPT (Codex) does not open a chat in time, OpenBot now restarts it when the running tasks and
  background jobs of your other agents end. Those agents keep working, and a message that you send
  again waits for the restart. Before, every new chat could fail until the computer or the server
  restarted, and the error told you to click Restart in Providers, which a hosted server does not have.
  On a joined server, the server must also be on this version.
