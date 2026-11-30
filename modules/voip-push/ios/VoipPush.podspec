Pod::Spec.new do |s|
  s.name           = 'VoipPush'
  s.version        = '1.0.0'
  s.summary        = 'iOS VoIP (PushKit) pushes for incoming calls'
  s.description    = 'Registers for PushKit at launch, gives the VoIP token to JS and shows each VoIP push as a CallKit call through CallKeep'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.dependency 'RNCallKeep'
  s.frameworks = 'CallKit', 'PushKit'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"
  # Only the PushKit class's interface is Swift's business; CallKeep's React headers stay in the .m
  s.public_header_files = "OTRVoipPush.h"
end
