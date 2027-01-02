### Added

- Start a new thread from the sidebar agent menu in the web app.
- Show the server resource meter on the Usage page and open Usage filtered to the current agent in
  the web app.
- Download generated workflow media files in the web app.
- Stop active Codex subagent turns from the conversation composer in the web app.
- Show usage limit cards inside channel conversations in the web app.

### Fixed

- Hide New thread and Codex subagent Stop in the web app for view-only members.
- Deliver notifications again when you unmute a paused agent from the sidebar. Before, unmuting
  removed the muted icon while the pause still blocked notifications until it ended.
- Keep separate capabilities and live notification updates for background servers in the web app.
  Before, the web app applied the active server's capabilities to every server and dropped
  notification changes from other connected servers.
- Keep the open chat active when you select Agents on a wide screen in the web app, and open chats
  and first-agent setup in the active pane on narrow windows. Before, selecting Agents marked the
  open chat as hidden, and narrow windows could stay on the sidebar when opening a chat or setup.
- Fit split side panels, notification exception rows, workflow starter cards, profile columns, usage
  tables, Wrapped cards, and the sidebar in narrow computer windows (380 to 721 px), and keep
  pointer hover highlights below 601 px.
- Route Gemini live voice requests to the server that started the call in the web app, refresh
  installed ACP agents after install, show error references when server settings fail to load, apply
  your chat color and response style in channels, and use the default description when creating an
  agent without one. Before, switching servers sent Gemini live requests to the wrong host, newly
  installed ACP agents did not show until settings reopened, channel messages ignored your color and
  response style, and blank agent descriptions stayed empty.
- Clear server last-online times and first-run prompts when a desktop session expires, remove cached
  workspace frames of an account that signs out on desktop, and clear the previous account's cached
  host list, agent pictures, workspace frames, composer drafts, thread queue edits, unsaved App
  Studio data, last-online times, first-run prompts, and startup window state when switching accounts
  in the web app. Before, those caches stayed in local storage after expiry or an account switch.
  Unsent desktop messages and unsaved App Studio data stay for the same account across session
  expiry.
