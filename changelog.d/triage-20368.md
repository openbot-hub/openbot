### Fixed

- When Gemini's safety filters block a request, a Gemini agent now stops at once and shows a clear
  message. Before, the agent continued without a message when a background command finished, also in
  channel tasks.
