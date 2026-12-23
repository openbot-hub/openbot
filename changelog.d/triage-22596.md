### Fixed

- On Linux with Wayland, OpenBot keeps the GPU on after the GPU driver fails on Wayland, for example on
  AMD Polaris cards (RX 400 and RX 500) with Mesa 26.3. The next start uses XWayland with the GPU. Before,
  OpenBot drew on the CPU from then on, so it was slow and could leave black rectangles in the window.
