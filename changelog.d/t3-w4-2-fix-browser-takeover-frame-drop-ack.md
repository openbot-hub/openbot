### Fixed

- Clicking, dragging, and scrolling in a live browser view on a joined server now stay responsive when frames drop or fail to decode. Before, a missing frame size or an unacknowledged frame could drop pointer input, slow the live view to one frame per second, or end it with "The live view fell too far behind.".
