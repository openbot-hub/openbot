### Fixed

- **GitHub Copilot** replies that stop too early now show the correct reason. When Copilot wrote a part of its answer and then sent nothing more, OpenBot kept the text but said "No response was returned". It now says that the model stopped before its answer was complete. When Copilot does not answer a message that you sent while it worked, OpenBot says that the last message has no answer. For a joined server, update the server too.
