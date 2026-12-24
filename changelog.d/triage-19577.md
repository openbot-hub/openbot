### Fixed

- On Windows, OpenBot now shows "Update required" for Hermes Agent 0.22.6 to 0.23.5 and tells you to
  update it with `hermes update`. These versions can stop while they connect. Before, OpenBot waited
  for 30 seconds and then said only that the computer may be busy. Hermes from the Microsoft Store
  does not have this problem and starts as before.
