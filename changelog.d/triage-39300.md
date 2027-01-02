### Fixed

- OpenBot starts and updates again when a part of its database is missing. It now repairs this at the start. Before,
  an agent could stop getting messages with "no such index", and an update could stop OpenBot from opening.
