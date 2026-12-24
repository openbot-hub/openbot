### Fixed

- When OpenBot could not read the saved 1Password connection at start, for example because the Mac
  Keychain was locked, 1Password showed "Not connected" with no reason, and agents said that no
  password manager was connected. Now the 1Password page in Marketplace tells you to restart
  OpenBot, and lets you disconnect 1Password and connect it again if the error stays. Agents say that
  1Password could not be read.
