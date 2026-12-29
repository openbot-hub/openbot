### Changed

- A workflow no longer sends an email that contains a password or key saved in OpenBot, also when OpenBot never used that
  login. It saves the email in **Drafts** with `[redacted]` in that place, and the step tells you why. Check the draft
  and send it from there. A price, a date or a common word that equals a saved password does not stop an email. On a
  joined server, the server must be on the new version.
