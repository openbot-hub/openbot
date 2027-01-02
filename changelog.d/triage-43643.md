### Fixed

- When a ChatGPT usage limit message also mentions credits, OpenBot no longer says that the model has no
  credits left. With a backup model, the agent now goes back to its own model later. Without one, the
  message waits and OpenBot tries it again.
