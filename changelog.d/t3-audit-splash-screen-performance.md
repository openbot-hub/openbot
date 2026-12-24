### Changed

- On a computer with no GPU, the start screen is a still picture from the first frame, so it uses
  almost no CPU. Before, it could move until the app opened. The first start on such a computer can
  still move for a moment.
- On a computer that cannot keep up, the start screen moves at an even 30 fps, or stops as a still
  picture after its first movement. It goes back to the full rate when the computer can do it.
