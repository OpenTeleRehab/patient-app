package org.hi.patient.callservice

import android.content.Intent
import androidx.core.content.ContextCompat
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class CallServiceModule : Module() {
  private val context
    get() = requireNotNull(appContext.reactContext)

  override fun definition() = ModuleDefinition {
    Name("CallService")

    // The app was swiped away from the recent apps while the service ran (a call was going on)
    Events("onAppClosed")

    OnStartObserving("onAppClosed") {
      CallForegroundService.taskRemovedListener = { sendEvent("onAppClosed") }
    }

    OnStopObserving("onAppClosed") { CallForegroundService.taskRemovedListener = null }

    OnDestroy { CallForegroundService.taskRemovedListener = null }

    // Call while the app is in the foreground: Android doesn't let a background app start a microphone service
    Function("start") { title: String, text: String, withCamera: Boolean ->
      val intent = Intent(context, CallForegroundService::class.java)
        .putExtra(CallForegroundService.EXTRA_TITLE, title)
        .putExtra(CallForegroundService.EXTRA_TEXT, text)
        .putExtra(CallForegroundService.EXTRA_CAMERA, withCamera)
      ContextCompat.startForegroundService(context, intent)
    }

    Function("stop") {
      context.stopService(Intent(context, CallForegroundService::class.java))
    }
  }
}
