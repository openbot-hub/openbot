### Fixed

- A Gemini account no longer shows "This Gemini account is signed out" when the connection to Google stops
  for a moment. OpenBot keeps the sign-in, says that Gemini could not reach Google, and checks the account
  again by itself. Provider settings then show "Error", with no "Sign in again" button. When Google ends the
  sign-in, OpenBot still asks you to sign in again. A joined server must also be on the new version.
