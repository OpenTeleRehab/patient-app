package org.hi.patient.downloads

import android.content.ContentValues
import android.content.Context
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.webkit.MimeTypeMap
import androidx.annotation.RequiresApi
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// Android 11+ doesn't let an app pick the Download folder itself in the folder picker ("Can't use this folder"),
// so users had to create a folder first. MediaStore writes into Download directly, with no permission, from
// Android 10. Older versions use the picker (see src/utils/downloads.ts), where Download can be chosen.
class DownloadsModule : Module() {
  private val context: Context
    get() = requireNotNull(appContext.reactContext)

  override fun definition() = ModuleDefinition {
    Name("Downloads")

    Constant("isSupported") { Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q }

    Constant("canSaveToGallery") { Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q }

    // Resolves the saved file's content:// URI. A name already taken gets a number added by Android.
    // `subdirectory` is a path inside Download ("Export/chats"); MediaStore creates the folders.
    AsyncFunction("saveToDownloads") { sourceUri: String, fileName: String, subdirectory: String? ->
      requireQ()
      val folder =
        if (subdirectory.isNullOrBlank()) Environment.DIRECTORY_DOWNLOADS
        else "${Environment.DIRECTORY_DOWNLOADS}/${subdirectory.trim('/')}"
      save(Uri.parse(sourceUri), MediaStore.Downloads.EXTERNAL_CONTENT_URI, fileName, folder, null).toString()
    }

    // DCIM/OpenTeleRehab: Google Photos' main tab only lists DCIM (and backed-up folders); in Pictures/ or Movies/
    // the files were only under "On this device". Other galleries show the folder as an album. Writing our own
    // files there needs no permission from Android 10 (no READ_MEDIA_*, which Google Play restricts).
    AsyncFunction("saveToGallery") { sourceUri: String, fileName: String, kind: String ->
      requireQ()
      val isVideo = kind == "video"
      save(
        Uri.parse(sourceUri),
        if (isVideo) MediaStore.Video.Media.EXTERNAL_CONTENT_URI else MediaStore.Images.Media.EXTERNAL_CONTENT_URI,
        fileName,
        "${Environment.DIRECTORY_DCIM}/$GALLERY_FOLDER",
        // The image and video collections refuse any other MIME type, e.g. for a name without an extension
        if (isVideo) "video/mp4" else "image/jpeg",
      ).toString()
    }
  }

  private fun requireQ() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
      throw CodedException("ERR_UNSUPPORTED", "Saving to shared storage needs Android 10 or later", null)
    }
  }

  @RequiresApi(Build.VERSION_CODES.Q)
  private fun save(source: Uri, collection: Uri, fileName: String, folder: String, fallbackMimeType: String?): Uri {
    val resolver = context.contentResolver
    val values = ContentValues().apply {
      put(MediaStore.MediaColumns.DISPLAY_NAME, fileName)
      put(MediaStore.MediaColumns.MIME_TYPE, mimeTypeOf(fileName, fallbackMimeType))
      put(MediaStore.MediaColumns.RELATIVE_PATH, folder)
      // Hidden from other apps until it's completely written
      put(MediaStore.MediaColumns.IS_PENDING, 1)
    }
    val target = resolver.insert(collection, values)
      ?: throw CodedException("ERR_SAVE_FAILED", "Couldn't create $fileName in $folder", null)

    try {
      val input = resolver.openInputStream(source)
        ?: throw CodedException("ERR_SAVE_FAILED", "Couldn't read $source", null)
      input.use { from ->
        val output = resolver.openOutputStream(target)
          ?: throw CodedException("ERR_SAVE_FAILED", "Couldn't write $fileName to $folder", null)
        output.use { to -> from.copyTo(to) }
      }
      resolver.update(target, ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) }, null, null)
      return target
    } catch (error: Exception) {
      // A half-written file would otherwise stay there, hidden
      resolver.delete(target, null, null)
      throw error as? CodedException ?: CodedException("ERR_SAVE_FAILED", error.message, error)
    }
  }

  // Android adds an extension matching the MIME type when they differ, so it's taken from the name
  private fun mimeTypeOf(fileName: String, fallback: String?): String {
    val extension = fileName.substringAfterLast('.', "").lowercase()
    val mimeType = MimeTypeMap.getSingleton().getMimeTypeFromExtension(extension)
    return when {
      mimeType == null -> fallback ?: "application/octet-stream"
      // A picture saved as a video (or the reverse) would be refused by the collection
      fallback != null && mimeType.substringBefore('/') != fallback.substringBefore('/') -> fallback
      else -> mimeType
    }
  }

  private companion object {
    const val GALLERY_FOLDER = "OpenTeleRehab"
  }
}
