package org.hi.patient.smsretriever

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.os.Build
import android.util.Base64
import androidx.core.content.ContextCompat
import com.google.android.gms.auth.api.phone.SmsRetriever
import com.google.android.gms.common.api.CommonStatusCodes
import com.google.android.gms.common.api.Status
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.nio.charset.StandardCharsets
import java.security.MessageDigest

// SMS Retriever needs no SMS permission. The server ends the SMS with the app's hash (`getAppHash`, sent with the
// registration), which is how Android knows the message is for this app. Listening lasts 5 minutes.
class SmsRetrieverModule : Module() {
  private var receiver: BroadcastReceiver? = null

  private val context: Context
    get() = requireNotNull(appContext.reactContext)

  override fun definition() = ModuleDefinition {
    Name("SmsRetriever")

    Events("onSmsReceived")

    // The 11-character hash of the package name and signing certificate (Google's AppSignatureHelper). It differs
    // between debug and release signing; the server puts whatever the app sent at the end of the SMS.
    Function("getAppHash") { appHash() }

    AsyncFunction("start") { promise: Promise ->
      registerReceiver()
      SmsRetriever.getClient(context).startSmsRetriever()
        .addOnSuccessListener { promise.resolve(true) }
        .addOnFailureListener { promise.resolve(false) }
    }

    Function("stop") { unregisterReceiver() }

    OnDestroy { unregisterReceiver() }
  }

  private fun registerReceiver() {
    if (receiver != null) {
      return
    }
    val smsReceiver = object : BroadcastReceiver() {
      override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != SmsRetriever.SMS_RETRIEVED_ACTION) {
          return
        }
        val extras = intent.extras ?: return
        val status = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
          extras.getParcelable(SmsRetriever.EXTRA_STATUS, Status::class.java)
        } else {
          @Suppress("DEPRECATION")
          extras.get(SmsRetriever.EXTRA_STATUS) as? Status
        }
        if (status?.statusCode == CommonStatusCodes.SUCCESS) {
          extras.getString(SmsRetriever.EXTRA_SMS_MESSAGE)?.let { sendEvent("onSmsReceived", mapOf("message" to it)) }
        }
      }
    }
    // Only Google Play services may send it (SEND_PERMISSION), and it comes from outside the app (exported)
    ContextCompat.registerReceiver(
      context,
      smsReceiver,
      IntentFilter(SmsRetriever.SMS_RETRIEVED_ACTION),
      SmsRetriever.SEND_PERMISSION,
      null,
      ContextCompat.RECEIVER_EXPORTED,
    )
    receiver = smsReceiver
  }

  private fun unregisterReceiver() {
    receiver?.let {
      try {
        context.unregisterReceiver(it)
      } catch (_: IllegalArgumentException) {
        // Already gone
      }
    }
    receiver = null
  }

  private fun appHash(): String? {
    val packageName = context.packageName
    val signatures = try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
        context.packageManager
          .getPackageInfo(packageName, PackageManager.GET_SIGNING_CERTIFICATES)
          .signingInfo?.apkContentsSigners
      } else {
        @Suppress("DEPRECATION")
        context.packageManager.getPackageInfo(packageName, PackageManager.GET_SIGNATURES).signatures
      }
    } catch (_: PackageManager.NameNotFoundException) {
      null
    } ?: return null
    val signature = signatures.firstOrNull() ?: return null

    val digest = MessageDigest.getInstance("SHA-256")
    digest.update("$packageName ${signature.toCharsString()}".toByteArray(StandardCharsets.UTF_8))
    val hash = digest.digest().copyOfRange(0, 9)
    return Base64.encodeToString(hash, Base64.NO_PADDING or Base64.NO_WRAP).substring(0, 11)
  }
}
