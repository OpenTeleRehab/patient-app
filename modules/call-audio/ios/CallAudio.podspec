Pod::Spec.new do |s|
  s.name           = 'CallAudio'
  s.version        = '1.0.0'
  s.summary        = 'Hands Twilio Video audio to CallKit on iOS'
  s.description    = 'Turns Twilio Video audio device on and off as CallKit activates and deactivates the audio session'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  # The version react-native-twilio-video-webrtc uses
  s.dependency 'TwilioVideo', '~> 4.6'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"
end
