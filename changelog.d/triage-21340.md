### Fixed

- A Hermes agent no longer fails with "Hermes does not offer … now" for a ChatGPT model that Hermes can
  use but leaves out of its model list for a time, such as GPT-6.2 Astra. Before, OpenBot refused the
  message without asking Hermes. When Hermes really cannot use the model, the chat still says so and the
  agent moves to its backup model. On a joined server, the server must also be on this version.
