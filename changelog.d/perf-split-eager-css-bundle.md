### Changed

- Load web client, desktop window, lazy view, and math stylesheets on demand instead of loading the full workspace CSS bundle up front. The signed-out web app downloads 77% less CSS and the signed-in workspace downloads 29% less CSS at start, with no change to layout or appearance.
