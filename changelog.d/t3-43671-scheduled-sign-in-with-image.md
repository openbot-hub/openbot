### Fixed

- Agents now recognize a sign-in form that asks for the characters in a picture, and try to solve it
  themselves before they sign in, also in a routine. Before, OpenBot recognized only the CAPTCHAs of
  known services, so the agent did not know that it can try, and asked you to take over each time. A
  model can still refuse to solve a CAPTCHA. On a joined server, the server must also have this version.
