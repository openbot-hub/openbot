### Fixed

- Codex agents work again when a managed Codex policy requires automatic review, for example in a
  ChatGPT Edu or Enterprise workspace. Before, each message, channel task and routine failed with
  "invalid thread settings override". Each such agent now tells you once that Codex approves or
  declines its actions, so OpenBot does not ask you first. A server must also be on the new version.
