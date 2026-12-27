### Changed

- The internal fork now skips automatic OpenBot account requests, plugin catalog refreshes, analytics and app update checks at startup by default. Other providers can still use the network. Only `OPENBOT_CLOUD_ENABLED=true` restores normal behavior after a restart. **Review security patches manually while automatic update checks are off.**
