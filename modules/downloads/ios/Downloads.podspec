Pod::Spec.new do |s|
  s.name           = 'Downloads'
  s.version        = '1.0.0'
  s.summary        = 'Saves downloaded pictures and videos to Photos'
  s.description    = 'Adds a downloaded picture or video to the photo library with add-only access'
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
