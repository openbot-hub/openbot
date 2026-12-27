### Fixed

- `openbot-cli run --wait` and the Local scripts API now report a task as completed only when all its work ends.
  Before, OpenBot could still check the answer or continue the task, so the next `openbot-cli agent new-chat` was
  refused. `openbot-cli list --json` now shows `working` during that check.
- When OpenBot continues a task of a local script, the result now also has the earlier answers: in the text output, and
  as `earlierAnswers` with `--json`.
