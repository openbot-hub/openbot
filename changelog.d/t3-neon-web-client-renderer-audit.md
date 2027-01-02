### Fixed

- Load the Wrapped recap for the server you switch to on desktop. Before, OpenBot kept showing the
  recap of the first server opened at launch.
- Deliver notifications again when you unmute a paused agent or server from the sidebar. Before,
  unmuting removed the muted icon while the pause still blocked notifications until it ended.
- Keep separate capabilities and live notification updates for background servers in the web app.
  Before, the web app applied the active server's capabilities to every server and dropped
  notification changes from other connected servers.
- Keep the open chat active when you select Agents on a wide screen in the web app, and open chats
  and first-agent setup in the active pane on narrow windows. Before, selecting Agents marked the
  open chat as hidden, and narrow windows could stay on the sidebar when opening a chat or setup.
- Fit split side panels, notification exception rows, workflow starter cards, profile columns, usage
  tables, Wrapped cards, and the sidebar in narrow computer windows (380 to 721 px), and keep
  pointer hover highlights below 601 px.
- Add missing desktop controls and fixes to the web app: start a new thread from the sidebar agent
  menu, show the server resource meter and agent filter on Usage, download workflow media, stop
  Codex subagent turns, route Gemini live voice calls to the server that started them, cancel
  in-progress MCP sign-in relays, refresh installed ACP agents, show server settings error
  references, and keep channel chat color, response style, and usage limit cards.
- Clear cached workspace data on desktop session expiry and across account switches in desktop and
  web, while keeping unsent desktop messages for the same account.
