### Fixed

- Keep a skill that the chat review saved in the skill library when the agent cannot reload its
  skills after the install. Before, the skill stayed installed for the agent but was gone from the
  library. The review then asked to add lessons to it, and the agent could not save them.
- The chat review no longer asks to add a lesson to a skill that is not in the skill library.
- When a skill is installed for an agent but is gone from the skill library, the agent now gets the
  steps to save it again. Before, it only read that the skill does not exist.
