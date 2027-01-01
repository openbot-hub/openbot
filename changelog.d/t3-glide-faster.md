### Fixed

- Glide now stops less often with an error. When it plans a step that it must not do, such as a click in a
  terminal or a password manager, it looks at the screen again and tells you the step to do. Before, the
  request failed.
- When you speak again while Glide prepares an answer, Glide keeps its connection to the model ready. Before, the
  next answer had to wait for a new connection.
- Glide waits longer for a slow first answer from Gemini before it tries again.
- Computer Use and Glide now use a newer desktop driver. On a Mac, fewer screenshots stop, and a screen that is
  not locked no longer counts as locked. On Windows, the first click in a menu that you open again works, and
  windows without a title show in the window list.
- On Windows and Linux, Glide no longer opens and closes many times when you hold its shortcut a little too long.
  The shortcuts for **Ask about the screen**, reading selected text and dictation have the same fix.
- On Windows, Glide no longer says that a click was not sent when the click opened another window. It looks at the
  screen and continues.
- When an app refuses a step, Glide now knows why and tries a different way. A long task can recover more times.
- Glide continues as soon as the screen is ready after a click, and does not always wait for the full planned time.
- Glide does simple requests in fewer steps.
