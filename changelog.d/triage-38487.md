### Fixed

- When you replace an API key or password for one agent, the new value now stays. Before, an older key
  file of that agent could put the old value back, although the form said that the key was saved. The
  same is true for a key that you change or delete in Server settings > Vault.
- When you ask an agent in Slack, Discord, Telegram or WhatsApp to replace a saved key, the agent now
  knows that no key was entered. It tells you to use the form in OpenBot or Server settings > Vault.
