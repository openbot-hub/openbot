### Fixed

- Ask about the screen now also works on a Linux Wayland desktop with more than one monitor, such as
  Hyprland, when OpenBot must use screen sharing to take the picture and the monitor under the
  pointer has a different shape from the other monitors. Before, it failed with "The screen capture
  failed. Try again." When OpenBot cannot tell which monitor the system captured, it now says so,
  and suggests that you attach a screenshot to the chat instead.
