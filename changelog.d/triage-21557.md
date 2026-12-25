### Fixed

- Open the Slack Allow page when you select Reconnect for a Slack workspace that no longer accepts
  OpenBot. Before, Reconnect did nothing, also from a computer that joined the server.
- Keep a Slack workspace working on your other servers when you disconnect it on one server. The
  OpenBot app now stays in the Slack workspace after Disconnect, and Slack still sends it messages.
  If no other OpenBot server uses it, remove the app in Slack. The Disconnect dialog says this too.
