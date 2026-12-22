### Fixed

- A webhook routine or workflow accepts JSON from senders that use a `+json` content type, such as
  DigitalOcean alerts and other CloudEvents senders (`application/cloudevents+json`). Before, OpenBot
  refused these requests with a 415 error.
