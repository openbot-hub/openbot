### Fixed

- Messages to a Hermes agent no longer fail with "Internal error: model_switch_cancelled" when Hermes
  asks to confirm the agent's model, for example in a long chat or a new chat. When the model costs
  much more than most models, or its provider can use your messages to train its models, an agent that
  asks first shows the usual approval card, and the message waits for your answer. On a joined server,
  the server must also be on the new version.
