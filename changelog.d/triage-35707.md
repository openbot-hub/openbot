### Fixed

- On macOS and Linux, including servers, a sign-in page in the OpenBot browser, such as Microsoft or
  Meta, no longer stays on a spinner when its passkey request also allows a security key, or does not
  say which devices it allows. The OpenBot browser cannot show a passkey prompt on these systems. Now
  it refuses such a request at once, so the site can offer its other sign-in methods. A USB security
  key no longer works for these requests. It can still answer a request that is only for security keys.
