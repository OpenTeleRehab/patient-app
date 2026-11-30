import ExpoModulesCore

public class VoipPushModule: Module {
  public func definition() -> ModuleDefinition {
    Name("VoipPush")

    Events("onTokenChange")

    OnStartObserving {
      OTRVoipPush.shared.onTokenChange = { [weak self] token in
        self?.sendEvent("onTokenChange", ["token": token ?? ""])
      }
    }

    OnStopObserving {
      OTRVoipPush.shared.onTokenChange = nil
    }

    Function("getToken") { () -> String? in
      OTRVoipPush.shared.token
    }
  }
}
