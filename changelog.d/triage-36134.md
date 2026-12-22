### Fixed

- When OpenBot cannot finish entering a password or a code on a sign-in page, the page now stays on the
  same step after you choose "I'm done". Before, OpenBot loaded the page again, so a sign-in on one page
  went back to its first step, and a key that a site shows only once was lost. OpenBot still loads the
  page again when the password or the code is visible in it. On a server, this needs the new version on
  the server.
