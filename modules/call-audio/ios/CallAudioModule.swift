import ExpoModulesCore
import TwilioVideo

// Twilio Video with CallKit (Twilio's documented setup): the audio device stays off until CallKit has activated the
// audio session for the call, and goes off again when CallKit takes it away. Otherwise Twilio starts audio on its own
// and iOS stops the microphone and sound when the app leaves the foreground or the phone locks.
public class CallAudioModule: Module {
  public func definition() -> ModuleDefinition {
    Name("CallAudio")

    // Audio off until CallKit activates the session; `block()` sets the session up for a voice call
    Function("prepare") {
      let device = Self.defaultDevice()
      device.isEnabled = false
      device.block()
    }

    // Also set back to true after a call so audio works normally again
    Function("setEnabled") { (enabled: Bool) in
      Self.defaultDevice().isEnabled = enabled
    }
  }

  // Set up once: it can't be replaced while a room is connected
  private static func defaultDevice() -> DefaultAudioDevice {
    if let device = TwilioVideoSDK.audioDevice as? DefaultAudioDevice {
      return device
    }
    let device = DefaultAudioDevice()
    TwilioVideoSDK.audioDevice = device
    return device
  }
}
