### Fixed

- A local model server that you add or that OpenBot finds at an address with no path, such as
  `http://127.0.0.1:8080`, now gets `/v1` added to its Base URL when the server answers
  chats only there, or lists its models only there. An address where chats work does not change
  when it also lists the models. Before, the model list loaded but each chat failed with a 404. "Find models" in the
  custom provider form shows the new Base URL before you save. Saved providers do not change: to
  fix one, open it, select "Find models" and save. On a joined server, the server must also be on
  the new version.
