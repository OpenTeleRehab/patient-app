#import "OTRVoipPush.h"

#import <CallKit/CallKit.h>
#import <PushKit/PushKit.h>
#import <RNCallKeep/RNCallKeep.h>
#import <UIKit/UIKit.h>

static NSString *const kVideoCallStarted = @"jitsi_call_video_started";

// JavaScript gives a call up after 60 s (`RING_TIMEOUT`) and tells the caller it was missed. This only takes the call
// off the screen if JavaScript never did (it didn't start, or was suspended), so it doesn't ring for good.
static const NSTimeInterval kRingTimeout = 65;

// CallKeep's reason for a call nobody answered
static const int kEndReasonUnanswered = 3;

@interface OTRVoipPush () <PKPushRegistryDelegate>

@property (nonatomic, strong, nullable) PKPushRegistry *registry;
@property (nonatomic, readwrite, copy, nullable) NSString *token;
@property (nonatomic) BOOL isCallKeepSetUp;

@end

@implementation OTRVoipPush

+ (OTRVoipPush *)shared
{
  static OTRVoipPush *shared;
  static dispatch_once_t once;
  dispatch_once(&once, ^{
    shared = [OTRVoipPush new];
  });
  return shared;
}

- (void)start
{
  if (self.registry != nil) {
    return;
  }

  self.registry = [[PKPushRegistry alloc] initWithQueue:dispatch_get_main_queue()];
  self.registry.delegate = self;
  self.registry.desiredPushTypes = [NSSet setWithObject:PKPushTypeVoIP];
}

- (void)setToken:(NSString *)token
{
  _token = [token copy];
  if (self.onTokenChange != nil) {
    self.onTokenChange(token);
  }
}

#pragma mark - PKPushRegistryDelegate

- (void)pushRegistry:(PKPushRegistry *)registry
    didUpdatePushCredentials:(PKPushCredentials *)credentials
                     forType:(PKPushType)type
{
  if (![type isEqualToString:PKPushTypeVoIP]) {
    return;
  }

  const unsigned char *bytes = credentials.token.bytes;
  NSMutableString *hex = [NSMutableString stringWithCapacity:credentials.token.length * 2];

  for (NSUInteger i = 0; i < credentials.token.length; i++) {
    [hex appendFormat:@"%02x", bytes[i]];
  }

  self.token = hex;
}

- (void)pushRegistry:(PKPushRegistry *)registry didInvalidatePushTokenForType:(PKPushType)type
{
  if ([type isEqualToString:PKPushTypeVoIP]) {
    self.token = nil;
  }
}

#if __IPHONE_OS_VERSION_MAX_ALLOWED >= 260400
// iOS 26.4 and later call this one instead of the one below, and say when a push needn't be shown on the CallKit
// screen. `mustReport` is also NO during a call or for a late push, so the app has to be open too. Never skip CallKit
// when it's YES: iOS would end the app.
- (void)pushRegistry:(PKPushRegistry *)registry
    didReceiveIncomingVoIPPushWithPayload:(PKPushPayload *)payload
                                 metadata:(PKVoIPPushMetadata *)metadata
                    withCompletionHandler:(void (^)(void))completion API_AVAILABLE(ios(26.4))
{
  if (!metadata.mustReport && self.onForegroundCall != nil &&
      UIApplication.sharedApplication.applicationState == UIApplicationStateActive) {
    self.onForegroundCall([self callPayload:payload]);
    completion();
    return;
  }

  [self reportCall:payload withCompletionHandler:completion];
}
#endif

// Before iOS 26.4, also with the app open: iOS ends the app, and stops delivering VoIP pushes to it, if a push isn't
// reported as a CallKit call
- (void)pushRegistry:(PKPushRegistry *)registry
    didReceiveIncomingPushWithPayload:(PKPushPayload *)payload
                              forType:(PKPushType)type
                withCompletionHandler:(void (^)(void))completion
{
  [self reportCall:payload withCompletionHandler:completion];
}

#pragma mark - Private

- (NSDictionary<NSString *, NSString *> *)callPayload:(PKPushPayload *)payload
{
  NSMutableDictionary<NSString *, NSString *> *call = [NSMutableDictionary new];

  // `call_token`: a token for the call's room only, so a call answered on the lock screen can be joined without the
  // PIN (`joinWithPushToken`); empty from servers without it
  for (NSString *key in @[ @"_id", @"rid", @"title", @"body", @"call_token" ]) {
    id value = payload.dictionaryPayload[key];
    call[key] = [value isKindOfClass:[NSString class]] ? value : @"";
  }

  return call;
}

// Shown at once, whatever the push holds; JavaScript then takes the call over from CallKeep's
// `didDisplayIncomingCall` (the payload is passed on) and ends it if it shouldn't ring (busy, already rung, not a
// call start)
- (void)reportCall:(PKPushPayload *)payload withCompletionHandler:(void (^)(void))completion
{
  NSDictionary<NSString *, NSString *> *call = [self callPayload:payload];
  NSString *title = call[@"title"];
  NSString *callerName = title.length > 0 ? title : @"OpenTeleRehab";
  // Lowercase, as CallKeep's answer and end events give it
  NSString *uuid = [[NSUUID UUID].UUIDString lowercaseString];

  [self setUpCallKeep];
  [RNCallKeep reportNewIncomingCall:uuid
                             handle:callerName
                         handleType:@"generic"
                           hasVideo:[call[@"body"] isEqualToString:kVideoCallStarted]
                localizedCallerName:callerName
                    supportsHolding:NO
                       supportsDTMF:NO
                   supportsGrouping:NO
                 supportsUngrouping:NO
                        fromPushKit:YES
                            payload:call
              withCompletionHandler:completion];

  dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(kRingTimeout * NSEC_PER_SEC)), dispatch_get_main_queue(), ^{
    [self endIfUnanswered:uuid];
  });
}

// CallKeep's provider must exist, with its delegate (which sends the answer and end events to JavaScript), before a
// call is reported. Launched by a push, JavaScript hasn't set it up yet, and on a phone that has never signed in
// it never has. The same options as `setupCallKeep` (src/call/system-call.ts), which this then stands for.
- (void)setUpCallKeep
{
  if (self.isCallKeepSetUp) {
    return;
  }

  self.isCallKeepSetUp = YES;
  [RNCallKeep setup:@{
    @"appName" : @"OpenTeleRehab",
    @"supportsVideo" : @YES,
    @"maximumCallGroups" : @"1",
    @"maximumCallsPerCallGroup" : @"1",
    // Who a patient called stays out of the phone's call history (their health is private)
    @"includesCallsInRecents" : @NO,
  }];
}

- (void)endIfUnanswered:(NSString *)uuid
{
  CXCallObserver *observer = [CXCallObserver new];

  for (CXCall *call in observer.calls) {
    if ([[call.UUID.UUIDString lowercaseString] isEqualToString:uuid] && !call.hasConnected && !call.hasEnded) {
      [RNCallKeep endCallWithUUID:uuid reason:kEndReasonUnanswered];
    }
  }
}

@end
