### Fixed

- On macOS and Linux, including servers, a page in the OpenBot browser no longer waits for minutes when
  no security key answers its passkey request, or when it asks to create a passkey. Now the request ends
  after 30 seconds, so the site can offer another method. Use your security key within 30 seconds, or
  try again.
