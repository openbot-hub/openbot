### Added

- On Mac, say the name of a menu command to Glide, such as “Export as PDF” or “Actual size”. Glide runs it at once in the app in front, without a model request and without moving your mouse pointer.

### Fixed

- Agents now address a button or field in an app in the form that the Computer Use driver accepts. Before, the instructions named an old form, so the first click could fail.

### Changed

- Computer Use now uses cua-driver 0.85.0. On Mac, a background click no longer takes the focus from the app that you use, and pop-up menus open more reliably. On Linux, OpenBot waits until a window has the focus before it types.
- In your signed-in Chrome, agents now work through one browser command that can also run JavaScript in the page. It works only when you turn on browser access in Settings > Computer Use.
