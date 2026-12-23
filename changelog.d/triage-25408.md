### Fixed

- A custom provider model on OpenCode now gets the images that you attach and the images that the
  agent opens, when "Images" shows as selected at Accepts and you did not change it. Before, the
  agent said that the model does not support image input in two cases: with an OpenCode version 1 that
  you installed yourself, such as 1.17.9, and when your own OpenCode config file lists the model as
  text only. On a joined server, the server must also be on the new version.
- With OpenCode version 1, when a model refuses an image, the chat now says that the model cannot
  read it and what to do, and your next message gets an answer. Before, each later message in that
  chat ended with no answer.
