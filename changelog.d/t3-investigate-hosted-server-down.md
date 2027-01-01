### Fixed

- Routine check scripts and agent commands on Linux servers no longer leak `dbus-daemon` and `gnome-keyring-daemon` processes over time, which could exhaust memory and drop Signal connections.
