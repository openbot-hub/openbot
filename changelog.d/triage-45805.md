### Fixed

- When you connect an app such as Cloudflare and its sign-in service answers slowly, the sign-in now
  finishes. Before, OpenBot stopped after 10 seconds, showed "The sign-in response did not arrive in
  time." just after the success page in the browser, and did not save the app. OpenBot now waits up
  to 45 seconds, and Cancel stops this wait at once. On a joined server, the server must also be on
  the new version.
