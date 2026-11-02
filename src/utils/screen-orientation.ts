import { requireOptionalNativeModule } from 'expo';

type ScreenOrientationModule = typeof import('expo-screen-orientation');

// The app is portrait (app.json); only the media viewer turns to landscape. Loaded lazily: importing
// expo-screen-orientation throws in a development build made before it was added, and this keeps the rest working there.
let orientationModule: ScreenOrientationModule | null | undefined;
const load = () => {
  if (orientationModule === undefined) {
    orientationModule = requireOptionalNativeModule('ExpoScreenOrientation')
      ? // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded only where it's linked
        (require('expo-screen-orientation') as ScreenOrientationModule)
      : null;
  }

  return orientationModule;
};

export const canRotate = () => !!load();

// Both resolve whether the lock was applied (the screen turns afterwards, if it wasn't that way already)
export async function lockLandscape() {
  const orientation = load();

  return (
    !!orientation &&
    orientation.lockAsync(orientation.OrientationLock.LANDSCAPE).then(
      () => true,
      () => false,
    )
  );
}

export async function lockPortrait() {
  const orientation = load();

  return (
    !!orientation &&
    orientation.lockAsync(orientation.OrientationLock.PORTRAIT_UP).then(
      () => true,
      () => false,
    )
  );
}
