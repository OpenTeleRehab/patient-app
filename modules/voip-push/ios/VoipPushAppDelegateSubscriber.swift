import ExpoModulesCore

// PushKit must be registered at every launch, before JavaScript runs: iOS launches the app in the background for a
// VoIP push and delivers it once the app has registered.
public class VoipPushAppDelegateSubscriber: ExpoAppDelegateSubscriber {
  public func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    OTRVoipPush.shared.start()
    return true
  }
}
