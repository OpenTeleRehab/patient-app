Pod::Spec.new do |s|
  s.name           = 'DeviceUid'
  s.version        = '1.0.0'
  s.summary        = 'The previous app device id (react-native-device-info getUniqueId) on iOS'
  s.description    = 'Reads the device id the previous app stored in the Keychain, so the server sees the same device'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"
end
