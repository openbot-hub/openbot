### Fixed

- With **Pool accounts** on, agents now use your ChatGPT accounts with a paid plan first. They use an account with the
  Free plan only when no paid account has room. Before, an agent could move to a Free account and lose its picture tool.
- When a ChatGPT agent runs on a Free plan or an API key and you ask for a picture, it now says that pictures with
  ChatGPT need a paid plan, and how to continue. It uses OpenBot credits only after you choose them. Routines and
  connected picture tools work as before. On a joined server, the server must also be on the new version.
