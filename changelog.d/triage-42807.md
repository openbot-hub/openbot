### Fixed

- Skills: when a skill that an agent makes from a folder has a subfolder such as `skills/<skill>-<name>`
  with its own `SKILL.md`, the agent now gets a message that OpenBot installs it as a separate skill, and
  where. Before, there was no message, so the files looked missing and links to them did not work.
