### Fixed

- On ARM64 Docker hosts, instances now keep the host CPU list when LXCFS is active. The shorter list from LXCFS could cause Chromium to crash at startup.
