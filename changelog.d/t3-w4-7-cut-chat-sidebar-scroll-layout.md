### Fixed

- Scrolling long chats and sidebars with collapsed folders is now smoother. Before this change, scroll events triggered repeated layout checks, timer restarts, and extra GPU layers on collapsed or idle sidebar items.
- Sending a message in a long chat with visual pages or grouped activity now responds faster. Before this change, each new message wrote pending send state twice and re-processed unchanged timeline items.
