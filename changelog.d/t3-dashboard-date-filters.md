### Added

- A Dashboard tab or Overview can have shared week, month, year, and custom filters. Ask an agent
  to add, change, or remove one. A week is Monday to Sunday. Switching a filter updates date and
  matching charts right away, and the charts keep their colors. A chart with one value for each week
  or month keeps all of them and highlights the selected one. Week, month, and year filters stay
  together. Switching a filter also re-runs live card refresh commands with the selected values in
  `OPENBOT_FILTER_<KEY>` and `OPENBOT_DASHBOARD_FILTERS`. Use "Reset" to clear active filters. On a
  joined server, the server must also be on the new version.

### Changed

- Bar charts show days and weeks as short dates, such as "30 Nov", so more labels fit on the axis.
