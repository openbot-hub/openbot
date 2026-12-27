### Fixed

- Show a routine run as failed when its agent reports that it could not do the task. After one report
  and an answer such as "coverage is incomplete", the run showed "Succeeded". Now it shows "Failed"
  with the reason, unless the agent checks its steps and takes the report back. The same applies to
  channel routines, linked agents and workflow steps. On a joined server, the server must also have
  this version.
