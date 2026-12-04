import ExpoModulesCore

public class VoipPushModule: Module {
  public func definition() -> ModuleDefinition {
    Name("VoipPush")

    Events("onTokenChange", "onForegroundCall")

    OnStartObserving("onTokenChange") {
      OTRVoipPush.shared.onTokenChange = { [weak self] token in
        self?.sendEvent("onTokenChange", ["token": token ?? ""])
      }
    }

    OnStopObserving("onTokenChange") {
      OTRVoipPush.shared.onTokenChange = nil
    }

    OnStartObserving("onForegroundCall") {
      OTRVoipPush.shared.onForegroundCall = { [weak self] payload in
        self?.sendEvent("onForegroundCall", payload)
      }
    }

    OnStopObserving("onForegroundCall") {
      OTRVoipPush.shared.onForegroundCall = nil
    }

    Function("getToken") { () -> String? in
      OTRVoipPush.shared.token
    }
  }
}
