### Fixed

- A hosted server no longer restarts again and again when agents leave large temporary files. Before,
  these files filled the memory of the server. Update the server too: new temporary files then go to
  the disk, where they count toward the storage of the server.
