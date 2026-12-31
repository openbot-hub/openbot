### Fixed

- On macOS and Linux, a site such as Google no longer waits for minutes at a passkey step in the window
  that "Sign in on this computer" opens. OpenBot cannot show a passkey prompt there. Now it refuses the
  request at once, as in the OpenBot browser, so the site can offer its other sign-in methods. A request
  that only a security key can answer ends after 30 seconds. A USB security key no longer works in this
  window when the site also accepts other passkeys.
