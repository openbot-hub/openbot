### Fixed

- Save a sent email in Sent again when the first try fails. Before, OpenBot tried one time and did not tell you, so
  the email was delivered but was not in Sent, and its text could come back as a draft. OpenBot now tries again for a
  few minutes and never sends the email a second time. If it still cannot save the copy, it moves the saved draft of
  the email to Archive, the Email page shows a warning, and an agent that sent the email knows it too. On a joined
  server, the server must also be on the new version.
