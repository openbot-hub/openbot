# OpenBot mobile, iOS 15 port (unofficial)

An unofficial port of the OpenBot mobile app (`apps/mobile`) that runs on iOS 15.1 and newer, for older iPhones
such as the iPhone 7 Plus. It is based on the upstream project [nightly-labs/openbot](https://github.com/nightly-labs/openbot)
and is not affiliated with or supported by its authors. License: PolyForm Noncommercial 1.0.0 (see `LICENSE`).

## What changed

- Expo SDK 55 / React Native 0.83 (upstream targets a newer SDK). Deployment target lowered to iOS 15.1.
- Newer-SDK APIs rewritten for SDK 55: file system, gesture handler, Skia paths, router headers and toolbars.
- Chat list uses the plain Legend List (the keyboard-aware wrapper crashes on this stack), so there is no keyboard-lift animation.
- Reduced motion is the default to keep older phones smooth. Turn animations back on in Settings.
- Directory request timeout raised from 15 s to 30 s to cut "Reconnecting" banners.

## Not available on iOS 15

Live Activities, lock-screen widgets, Shortcuts/App Intents and the iOS 26 glass UI need newer iOS versions.
The Apple Watch app is not built. Push notifications are unverified (see `TASKS.md`).

## Build

GitHub Actions workflow `.github/workflows/build-ios-unsigned.yml` builds an unsigned IPA on a macOS runner
(`macos-26`, Xcode 26.6). It needs no secrets. Install the IPA with a signing tool of your choice.
Each build takes about 10 minutes. On the free plan, macOS minutes count ten times against the monthly allowance.

## Status

Tested on an iPhone 7 Plus running iOS 15.8.3. Expect rough edges.
See `TASKS.md` for the open items and `apps/mobile/` for the app source.
