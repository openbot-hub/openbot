### Fixed

- Agents can now update a skill when its last saved revision is damaged. Before, each update failed with
  the wrong error "The skill package must be under 50 MB", also for a very small skill.
- OpenBot now writes a saved skill fully to the disk before it uses it. Before, a power cut soon after the save could
  leave an empty skill.
