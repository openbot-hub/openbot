### Fixed

- An update installs also when a check for a newer version gets no answer, for example on an unstable internet
  connection. Before, OpenBot closed its windows, waited for 5 minutes, and then stopped with "Could not install the
  update".
- A check for updates that gets no answer now ends after a short time, and OpenBot checks again later. Before, OpenBot
  did not look for updates again until you restarted it.
