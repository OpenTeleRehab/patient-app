import type { PermissionResponse } from 'expo';
import { PermissionStatus, requireOptionalNativeModule } from 'expo';

export type GalleryKind = 'image' | 'video';

type DownloadsModule = {
  canSaveToGallery: boolean;
  isSupported: boolean;
  // iOS only
  requestGalleryPermission?: () => Promise<PermissionResponse>;
  // Android only
  saveToDownloads?: (sourceUri: string, fileName: string, subdirectory: string | null) => Promise<string>;
  saveToGallery(sourceUri: string, fileName: string, kind: GalleryKind): Promise<unknown>;
};

// null in Expo Go
const Downloads = requireOptionalNativeModule<DownloadsModule>('Downloads');

// Android 10+ in a development or store build
export const canSaveToDownloads = () => !!Downloads?.isSupported;

// Copies a local file (file:// or content://) into the shared Download folder, or a folder inside it (e.g.
// "Export/chats"); resolves its content:// URI
export function saveToDownloads(sourceUri: string, fileName: string, subdirectory?: string): Promise<string> {
  if (!Downloads?.saveToDownloads) {
    return Promise.reject(new Error('Saving to Downloads is not available'));
  }

  return Downloads.saveToDownloads(sourceUri, fileName, subdirectory ?? null);
}

// Android 10+ and iOS, in a development or store build
export const canSaveToGallery = () => !!Downloads?.canSaveToGallery;

// Android needs no permission to add its own files; iOS asks for add-only access to Photos
export async function requestGalleryPermission(): Promise<PermissionResponse> {
  if (Downloads?.requestGalleryPermission) {
    return Downloads.requestGalleryPermission();
  }

  return { status: PermissionStatus.GRANTED, granted: true, canAskAgain: true, expires: 'never' };
}

// Copies a local picture or video into the gallery: DCIM/OpenTeleRehab on Android, Photos on iOS
export async function saveToGallery(sourceUri: string, fileName: string, kind: GalleryKind): Promise<void> {
  if (!Downloads) {
    throw new Error('Saving to the gallery is not available');
  }

  await Downloads.saveToGallery(sourceUri, fileName, kind);
}
