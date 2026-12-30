### Fixed

- On Linux, OpenBot now keeps hardware acceleration after a single GPU process crash and switches to software rendering only after 6 crashes in 10 minutes. Before, one temporary GPU crash locked OpenBot on software rendering until the next Chromium major update or manual file deletion.
- On Linux, software rendering fallback records now expire after 3 days, after an OpenBot update, or after a healthy GPU start (including with `OPENBOT_DISABLE_GPU=0`), and Wayland sessions without an explicit `--ozone-platform=wayland` switch are now detected accurately for XWayland GPU recovery (while Crostini/Sommelier sessions stay on Wayland).
