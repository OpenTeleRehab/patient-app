import ExpoModulesCore
import Photos

final class SaveToPhotosException: GenericException<String>, @unchecked Sendable {
  override var reason: String {
    "Couldn't save \(param) to Photos"
  }
}

// Add-only access: it can save to Photos without seeing the library, so the prompt asks for less. Downloads
// that aren't pictures or videos stay in Documents/Downloads (src/utils/downloads.ts).
public class DownloadsModule: Module {
  public func definition() -> ModuleDefinition {
    Name("Downloads")

    // saveToDownloads is Android only
    Constant("isSupported") { false }

    Constant("canSaveToGallery") { true }

    // Shaped as Expo's PermissionResponse, for the app's settings dialog once it's denied
    AsyncFunction("requestGalleryPermission") { () async -> [String: Any] in
      var status = PHPhotoLibrary.authorizationStatus(for: .addOnly)
      if status == .notDetermined {
        status = await PHPhotoLibrary.requestAuthorization(for: .addOnly)
      }
      let granted = status == .authorized || status == .limited
      return [
        "status": granted ? "granted" : status == .notDetermined ? "undetermined" : "denied",
        "granted": granted,
        "canAskAgain": status == .notDetermined,
        "expires": "never",
      ]
    }

    // Photos names the copy itself, so `fileName` is unused here
    AsyncFunction("saveToGallery") { (sourceUri: String, _: String, kind: String) async throws in
      guard let url = URL(string: sourceUri), url.isFileURL else {
        throw SaveToPhotosException(sourceUri)
      }
      try await PHPhotoLibrary.shared().performChanges {
        if kind == "video" {
          PHAssetChangeRequest.creationRequestForAssetFromVideo(atFileURL: url)
        } else {
          PHAssetChangeRequest.creationRequestForAssetFromImage(atFileURL: url)
        }
      }
    }
  }
}
