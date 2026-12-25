### Fixed

- Swiping an agent or email row left now adds overshoot resistance and caps the circular action
  button at full size so it stays a clean circle. Before, pulling past the action button moved the
  row without resistance and scaled the circle past the row height, clipping its top and bottom.
