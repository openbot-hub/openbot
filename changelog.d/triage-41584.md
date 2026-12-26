### Fixed

- A Gemini agent now answers a message that has a damaged or incomplete photo. It says that it could not
  see the photo and asks for a new copy. Before, the message failed with a technical error, the agent
  changed to a backup model for no reason, and the next message could fail too.
