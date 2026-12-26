### Fixed

- When a photo for a Gemini agent is cut off or damaged, the agent now answers the rest of the message,
  says that it could not see the photo and asks for a new copy. Before, the message failed with a
  technical error, the agent changed to a backup model for no reason, and the next message could fail
  too. If Gemini itself refuses a photo, the chat now says so in plain words.
