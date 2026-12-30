### Fixed

- Type smoothly in the message composer without keystroke lag. OpenBot previously intercepted every typed character with `execCommand`, ran duplicate input updates, and scanned draft references on each keystroke.
- Open the Vault tab quickly with large login lists. OpenBot previously mounted all filter tabs at once without list virtualization, which froze the settings window with hundreds of saved logins.
- Keep long chats and routine threads responsive and lower memory use. OpenBot now virtualizes chats earlier, delays syntax token rendering for off-screen code blocks until they approach the viewport, and trims older loaded pages in routine threads when you switch away or return to the bottom.
