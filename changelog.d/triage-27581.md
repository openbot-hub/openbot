### Fixed

- An agent on OpenRouter or Pi that sends the same failed step 5 times in a row, or the same step
  with the same result 8 times in a row, now stops, and the chat says why. Before, the turn could
  repeat the step for hours and use many tokens. Agents on OpenCode, Gemini and other ACP providers
  already stopped in these cases. Update the server too, when your agents run on a joined server.
