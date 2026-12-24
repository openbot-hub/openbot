### Fixed

- Keep a message when Claude refuses your sign-in before the agent starts to work on it. The message,
  a routine run or work in a thread now waits in the queue with "Waiting - Claude needs sign-in". It
  runs after you sign in again, when you send a new message, or when a later try by OpenBot works.
  The chat shows one notice with a Sign in button. Before, each message failed and was never sent
  again, and each thread also posted the error to the main chat. Update the server too, when your
  agent runs on a joined server.
