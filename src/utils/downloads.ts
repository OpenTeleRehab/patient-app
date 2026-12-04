import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import type { GalleryKind } from '@/modules/downloads';
import { canSaveToDownloads, canSaveToGallery, saveToDownloads, saveToGallery } from '@/modules/downloads';
import { requestGallerySavePermission } from '@/permissions';
import { downloadFailureStatus } from '@/utils/download-status';

// Where the Android folder picker opens (Android 9 and older, Expo Go)
const ANDROID_DOWNLOADS_URI = 'content://com.android.externalstorage.documents/document/primary%3ADownload';

// Where saved files end up, so a screen can tell the user where to find them
export type DownloadPlace = 'downloads' | 'files' | 'gallery' | 'picked-folder';

export type DownloadDestination = {
  place: DownloadPlace;
  // Saves the file under its own name
  save: (file: File) => Promise<void>;
};

const folderDestination = (folder: Directory, place: DownloadPlace): DownloadDestination => ({
  place,
  save: async (file) => {
    await file.copy(folder);
  },
});

// Android 10+ saves straight into Download (`modules/downloads`): the folder picker can't use Download itself
// from Android 11, which left users creating a folder first. Older Android versions and Expo Go still ask for a
// folder, opening on Download; resolves undefined when that's cancelled. iOS uses Documents/Downloads, shown in
// the Files app (`enableFileSharing`).
export async function chooseDownloadDestination(): Promise<DownloadDestination | undefined> {
  if (Platform.OS === 'android') {
    if (canSaveToDownloads()) {
      return {
        place: 'downloads',
        save: async (file) => {
          await saveToDownloads(file.uri, file.name);
        },
      };
    }

    try {
      return folderDestination(await Directory.pickDirectoryAsync(ANDROID_DOWNLOADS_URI), 'picked-folder');
    } catch {
      return undefined;
    }
  }

  const downloads = new Directory(Paths.document, 'Downloads');

  if (!downloads.exists) {
    downloads.create();
  }

  return folderDestination(downloads, 'files');
}

// Pictures and videos go to the gallery (Android 10+, and iOS's Photos), where people look for them; elsewhere
// (Expo Go, Android 9 and older) they're saved like other downloads. Resolves undefined when access to Photos is refused.
export async function chooseGalleryDestination(kind: GalleryKind): Promise<DownloadDestination | undefined> {
  if (!canSaveToGallery()) {
    return chooseDownloadDestination();
  }

  if (!(await requestGallerySavePermission())) {
    return undefined;
  }

  return {
    place: 'gallery',
    save: async (file) => {
      await saveToGallery(file.uri, file.name, kind);
    },
  };
}

// The download itself failed (unreachable, or the server refused), as opposed to saving the file afterwards.
// `status` is the HTTP status when the server answered.
export class DownloadFailedError extends Error {
  status?: number;

  constructor(message: string, options?: ErrorOptions & { status?: number }) {
    super(message, options);
    this.status = options?.status;
  }
}

// Saved from a copy in the cache under `fileName`, in a folder of its own: two saves under the same name (a double
// tap, two files downloaded in the same second) would otherwise share one file, deleted by whichever ends first
async function saveThroughCache(
  fileName: string,
  destination: DownloadDestination,
  fill: (copy: File) => Promise<void>,
) {
  const folder = new Directory(Paths.cache, 'downloads', `${Date.now()}-${Math.random().toString(36).slice(2)}`);

  try {
    folder.create({ intermediates: true });

    const copy = new File(folder, fileName);

    await fill(copy);
    await destination.save(copy);
  } finally {
    if (folder.exists) {
      folder.delete();
    }
  }
}

export const downloadTo = (
  url: string,
  fileName: string,
  destination: DownloadDestination,
  headers?: Record<string, string>,
) =>
  saveThroughCache(fileName, destination, async (copy) => {
    try {
      // Not `File.downloadFileAsync`: on Android it gives up after 10 s without data, and the server sends nothing until
      // a treatment plan's PDF is ready. A task waits 60 s. Foreground, as iOS would otherwise use a background session.
      await File.createDownloadTask(url, copy, { headers, sessionType: 'foreground' }).downloadAsync();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);

      throw new DownloadFailedError(message, { cause: error, status: downloadFailureStatus(message) });
    }
  });

// A file already on the device (a chat attachment not uploaded yet, a cached picture), saved as `fileName`
export const saveLocalFile = (source: File, fileName: string, destination: DownloadDestination) =>
  saveThroughCache(fileName, destination, async (copy) => {
    await source.copy(copy);
  });
