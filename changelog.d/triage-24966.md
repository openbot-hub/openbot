### Fixed

- You can now save, replace or remove the Anthropic API key in Settings > Providers > Claude while Claude
  agents work. Before, OpenBot refused the change until no Claude agent worked, so on a busy server you
  could not save a key. Agents that work now finish on the old key, and each chat uses the new key from
  its next turn. On a joined server, the server must also be on this version.
