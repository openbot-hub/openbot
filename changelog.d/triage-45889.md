### Changed

- When the agent of a workflow step works but writes no answer, the step now shows as failed, with the reason and
  **Retry**, and the steps after it do not run. This includes an email or a message that has its own text. Before, the
  step and the email after it showed as done, also when no email was sent. A step that says that it has nothing to
  report still ends quietly. On a joined server, the server must also be on the new version.
