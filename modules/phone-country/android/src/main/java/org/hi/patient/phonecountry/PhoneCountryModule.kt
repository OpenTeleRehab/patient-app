package org.hi.patient.phonecountry

import android.content.Context
import android.telephony.TelephonyManager
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.modules.Module

// Neither needs a permission. Both are lower-case ISO 3166 codes, or null when unknown.
class PhoneCountryModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("PhoneCountry")

    // Empty without a SIM, or while it isn't ready yet
    Function("getSimCountry") { read { it.simCountryIso } }

    // The mobile network the phone is registered on: empty in airplane mode, possibly unreliable on CDMA
    Function("getNetworkCountry") { read { it.networkCountryIso } }
  }

  private fun read(getter: (TelephonyManager) -> String?): String? {
    val telephony = appContext.reactContext?.getSystemService(Context.TELEPHONY_SERVICE) as? TelephonyManager
      ?: return null

    return runCatching { getter(telephony) }.getOrNull()?.takeIf { it.isNotBlank() }
  }
}
