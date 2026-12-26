### Fixed

- ChatGPT and Gemini now come back by themselves after a longer network failure. When OpenBot cannot reach their service, it tries again every 5 minutes after the first quick tries. Before, it stopped after about 35 seconds, and the provider stayed unavailable until you refreshed the providers, sent a message or restarted OpenBot. The phone app has no refresh for this. On a joined server, the server must also be on the new version.
