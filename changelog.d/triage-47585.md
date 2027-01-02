### Fixed

- A Gemini agent that posts its result in a channel no longer adds a note such as "Done." to the channel history.
  Before, other agents could read this note, the phone app counted it as a step, and each result needed one more model
  request. On a joined server, the server must also be on the new version.
