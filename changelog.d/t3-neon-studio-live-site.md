### Fixed

- Delete empty live rooms of a shared App Studio app when sharing stops, count only occupied rooms
  toward the 100-room limit, and make reopened quick-match rooms joinable again. Before, empty rooms
  remained until their 10-minute timer ended.
- Refuse late live writes with status 410 after deleting a shared App Studio app, including after a
  Durable Object restart, without storing new data. Before, writes arriving during the 20-second
  route cache window could recreate live storage.
- Check the owner key on live App Studio owner calls before charging the site purse or spending the
  owner rate limit, with a separate limit for wrong keys. Before, repeated wrong-key calls drained
  the site purse or could lock out the owner.
- Retry failed live-data deletion after stopping a share, re-sharing, replacing a deleted or expired
  site, or removing an App Studio project. Before, a single failed delete request left live data
  behind until the daily cleanup alarm.
