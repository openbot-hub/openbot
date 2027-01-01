### Fixed

- Continue the download of a server update when the connection stops. Before, each attempt started
  again from zero, and the update could fail each time at the same point.
- Open the Schedule without reading the messages of each channel. On a server with long channel
  histories, each Schedule request could stop the server for a time.
