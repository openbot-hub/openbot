### Fixed

- When OpenAI cannot start GPT live voice, the message now says that the ChatGPT account can be the cause, and that you
  can turn off live voice in Settings to talk by voice. In the web client, it tells you to use a different ChatGPT account
  on the server. Before, it said only "Try again later", which did not help when the error stayed.
- When GPT live voice cannot start or stops, and OpenBot must hide the reason because it can hold a secret, the message
  no longer shows "[redacted-unscanned]". On a joined server, the server must also be on the new version.
