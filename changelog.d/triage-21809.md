### Fixed

- A new custom app with a URL is now saved before its sign-in starts. Before, a sign-in that you
  cancelled or that failed removed the app, so you could not add a sign-in app to it.
- The page of a Marketplace app with a saved account now has **Edit**, which opens the settings of the
  account and its sign-in app. To use your own Meta app with Meta Ads, choose "Add custom" in
  Marketplace, Apps, save `https://mcp.facebook.com/ads`, then choose "Edit" on the Meta Ads page.
- The page of a Marketplace app that takes an API key, such as PostHog, now shows an account that you added
  with a sign-in as its own row, with "Sign in again" and "Edit". Before, the page only offered "Change key".
