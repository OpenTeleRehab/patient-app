// TwilioVideo 4.x (pinned by react-native-twilio-video-webrtc 3.2.1) ships its framework with bitcode, which App Store
// Connect rejects since Xcode 14 ("Invalid Executable ... contains bitcode", 90482). Strip it from the pod after
// `pod install`, before Xcode embeds it; the framework is re-signed when it's embedded.
const { mergeContents } = require('@expo/config-plugins/build/utils/generateCode');
const { withPodfile } = require('expo/config-plugins');

const STRIP_BITCODE = [
  "    Dir.glob(File.join(installer.sandbox.root.to_s, 'TwilioVideo', '**', 'TwilioVideo.framework', 'TwilioVideo')).each do |binary|",
  "      system('xcrun', 'bitcode_strip', binary, '-r', '-o', binary) or raise \"bitcode_strip failed for #{binary}\"",
  '    end',
].join('\n');

module.exports = function withIosStripBitcode(config) {
  return withPodfile(config, (config) => {
    const result = mergeContents({
      tag: 'with-ios-strip-bitcode',
      src: config.modResults.contents,
      newSrc: STRIP_BITCODE,
      anchor: /post_install do \|installer\|/,
      offset: 1,
      comment: '#',
    });

    if (!result.didMerge && !result.didClear && !config.modResults.contents.includes('bitcode_strip')) {
      throw new Error('with-ios-strip-bitcode: could not add the bitcode strip to the Podfile post_install');
    }

    config.modResults.contents = result.contents;

    return config;
  });
};
