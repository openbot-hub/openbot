### Fixed

- End a Devin routine run that has nothing to report at once. Before, the agent could repeat an empty
  shell step 8 times until OpenBot ended the run, and each step used tokens. A joined server must also
  be on the new version.
