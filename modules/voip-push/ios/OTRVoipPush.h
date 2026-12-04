#import <Foundation/Foundation.h>

NS_ASSUME_NONNULL_BEGIN

// PushKit (VoIP) pushes for incoming calls. iOS delivers these even when it wouldn't wake the app for a silent
// push (app swiped away, Background App Refresh off, Low Power Mode), but requires every one to be shown as a
// CallKit call before the push handler returns, so that's done here rather than in JavaScript.
@interface OTRVoipPush : NSObject

@property (class, nonatomic, readonly) OTRVoipPush *shared;

// The device's VoIP token as hex, as APNs takes it; nil until PushKit gives one, or once it's invalidated
@property (nonatomic, readonly, copy, nullable) NSString *token;

@property (nonatomic, copy, nullable) void (^onTokenChange)(NSString *_Nullable token);

// Takes a call push while the app is open, which then rings it itself instead of the CallKit screen (iOS 26.4 and
// later); nil while nothing in the app can ring it
@property (nonatomic, copy, nullable) void (^onForegroundCall)(NSDictionary<NSString *, NSString *> *payload);

// Registers for VoIP pushes. Must run at every launch: iOS launches the app in the background for a push and
// delivers it only once the app has registered again.
- (void)start;

@end

NS_ASSUME_NONNULL_END
