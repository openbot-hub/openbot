### Fixed

- Start OpenBot faster when saved browser tabs exist. Saved tabs stay dormant until you open the
  Browser panel, wake a tab, or an agent uses it. Before, OpenBot created every saved browser view
  and session at startup.
- Keep remote browser takeover and live view responsive while you move the pointer, scroll, or type
  on busy pages. Before, every pointer or key event re-applied browser emulation settings, frame
  acknowledgements could delay pointer updates, and takeover could wait behind a background preview
  capture.
- Reduce background CPU load from hidden browser tabs and active live views by removing redundant
  30 Hz page captures. On a joined server, the server must also be on the new version.
