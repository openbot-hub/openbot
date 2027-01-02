### Fixed

- Show a routine run as interrupted in its own thread when the run ended because its start was never
  confirmed. Before, the thread showed "Running" and the timer did not stop. Threads that already
  show such a run are correct when you open them.
