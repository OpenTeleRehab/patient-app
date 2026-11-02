package org.hi.patient.callservice

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat

// Keeps the microphone (and the camera in a video call) working in the background, as Android 14+ requires
class CallForegroundService : Service() {
  companion object {
    const val EXTRA_TITLE = "title"
    const val EXTRA_TEXT = "text"
    const val EXTRA_CAMERA = "camera"
    private const val CHANNEL_ID = "call"
    private const val NOTIFICATION_ID = 7301
    // How long JS gets to tell the other side the call ended before the service stops anyway
    private const val TASK_REMOVED_GRACE_MS = 10_000L

    // Set by CallServiceModule while JS listens for `onAppClosed`
    @Volatile
    var taskRemovedListener: (() -> Unit)? = null
  }

  private val handler = Handler(Looper.getMainLooper())

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val manager = getSystemService(NotificationManager::class.java)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      manager?.createNotificationChannel(
        NotificationChannel(CHANNEL_ID, intent?.getStringExtra(EXTRA_TITLE) ?: "Call", NotificationManager.IMPORTANCE_LOW)
      )
    }

    // ic_notification is added by plugins/with-notification-icon.js
    val icon = resources.getIdentifier("ic_notification", "drawable", packageName)
      .takeIf { it != 0 } ?: applicationInfo.icon
    val openApp = packageManager.getLaunchIntentForPackage(packageName)?.let {
      PendingIntent.getActivity(this, 0, it, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    }
    val notification = NotificationCompat.Builder(this, CHANNEL_ID)
      .setContentTitle(intent?.getStringExtra(EXTRA_TITLE))
      .setContentText(intent?.getStringExtra(EXTRA_TEXT))
      .setSmallIcon(icon)
      .setOngoing(true)
      .setCategory(NotificationCompat.CATEGORY_CALL)
      .setContentIntent(openApp)
      .build()

    // The camera type is only allowed with the camera permission granted
    var type = ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
    val withCamera = intent?.getBooleanExtra(EXTRA_CAMERA, false) == true &&
      ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
    if (withCamera && Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      type = type or ServiceInfo.FOREGROUND_SERVICE_TYPE_CAMERA
    }
    ServiceCompat.startForeground(this, NOTIFICATION_ID, notification, type)
    return START_NOT_STICKY
  }

  // Swiped away from the recent apps during a call. The service kept the process (and the call in JS) going, so the
  // other side was never told it ended and every later call was answered busy. JS ends the call and stops the
  // service; if it can't, the service stops itself.
  override fun onTaskRemoved(rootIntent: Intent?) {
    taskRemovedListener?.invoke()
    handler.postDelayed({ stopSelf() }, TASK_REMOVED_GRACE_MS)
    super.onTaskRemoved(rootIntent)
  }

  override fun onDestroy() {
    handler.removeCallbacksAndMessages(null)
    ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
    super.onDestroy()
  }

  override fun onBind(intent: Intent?): IBinder? = null
}
