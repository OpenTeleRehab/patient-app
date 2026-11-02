import ExpoModulesCore
import Security
import UIKit

// Same lookup and storage as react-native-device-info's `getUniqueId()` (DeviceUID.m), so the server sees the same
// device after the update: Keychain (survives a reinstall), then NSUserDefaults, then the vendor id, then a random
// UUID, saved where it's missing.
private let uidKey = "deviceUID"

public class DeviceUidModule: Module {
  public func definition() -> ModuleDefinition {
    Name("DeviceUid")

    Function("getDeviceUid") { () -> String in
      let uid = Self.keychainValue()
        ?? UserDefaults.standard.string(forKey: uidKey)
        ?? UIDevice.current.identifierForVendor?.uuidString
        ?? UUID().uuidString

      if UserDefaults.standard.string(forKey: uidKey) == nil {
        UserDefaults.standard.set(uid, forKey: uidKey)
      }
      if Self.keychainValue() == nil {
        Self.saveToKeychain(uid)
      }
      return uid
    }
  }

  // The item exactly as DeviceUID.m writes it: account and service both "deviceUID"
  private static func keychainItem() -> [String: Any] {
    return [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly,
      kSecAttrAccount as String: uidKey,
      kSecAttrService as String: uidKey,
    ]
  }

  private static func keychainValue() -> String? {
    var query = keychainItem()
    query[kSecReturnData as String] = kCFBooleanTrue
    query[kSecMatchLimit as String] = kSecMatchLimitOne

    var result: CFTypeRef?
    guard SecItemCopyMatching(query as CFDictionary, &result) == errSecSuccess, let data = result as? Data else {
      return nil
    }
    return String(data: data, encoding: .utf8)
  }

  private static func saveToKeychain(_ uid: String) {
    var item = keychainItem()
    item[kSecValueData as String] = Data(uid.utf8)
    if SecItemAdd(item as CFDictionary, nil) == errSecDuplicateItem {
      SecItemDelete(keychainItem() as CFDictionary)
      SecItemAdd(item as CFDictionary, nil)
    }
  }
}
