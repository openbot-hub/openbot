### Fixed

- A complete answer such as "Estou rodando como o usuário ubuntu." or "I'm running as ubuntu." no
  longer starts an automatic continuation. Before, OpenBot read "rodando / running" as work in
  progress, so the agent got "The agent stopped before its next step" and sent the same answer
  again. An answer such as "I'm running the tests." still continues. Update the server too, when
  your agent runs on a joined server.
