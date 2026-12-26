### Fixed

- Remote desktop keeps a moving picture on a network that loses UDP, such as some VPNs. When OpenBot
  changes to the TCP relay, the picture is now less sharp for that session. Before, it could freeze
  after some seconds with "The connection to the host is too slow for the picture". The host must be on
  this version.
- When the remote desktop page loads again, the host now ends the earlier stream at once. Before, both
  streams could run for up to about 30 seconds and share the connection.
