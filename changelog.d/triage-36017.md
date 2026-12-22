### Fixed

- When a Gemini sign-in fails after the Google login, OpenBot now stops the sign-in in seconds and
  says why: Google must verify the account, Google does not let the account use Gemini, Gemini
  cannot reach Google, or Google could not set up the account. Before, the account showed "Finish
  the sign-in in the browser." for 5 minutes, and then only "The sign-in timed out."
