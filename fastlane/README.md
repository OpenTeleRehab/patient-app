fastlane documentation
----

# Installation

Make sure you have the latest version of the Xcode command line tools installed:

```sh
xcode-select --install
```

For _fastlane_ installation instructions, see [Installing _fastlane_](https://docs.fastlane.tools/#installing-fastlane)

# Available Actions

## Android

### android distribute

```sh
[bundle exec] fastlane android distribute
```

Upload the release APK to Firebase App Distribution

Options: apk (default android/app/build/outputs/apk/release/app-release.apk), groups, testers, notes

----


## iOS

### ios archive

```sh
[bundle exec] fastlane ios archive
```

Archive the iOS app and export an IPA into build/ios

Options: method (ad-hoc, app-store, development, enterprise; default app-store for live, else ad-hoc), configuration (Release), open (true: show the archive in Xcode Organizer)

----

This README.md is auto-generated and will be re-generated every time [_fastlane_](https://fastlane.tools) is run.

More information about _fastlane_ can be found on [fastlane.tools](https://fastlane.tools).

The documentation of _fastlane_ can be found on [docs.fastlane.tools](https://docs.fastlane.tools).
