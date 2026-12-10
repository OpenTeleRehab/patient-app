import { Camera } from 'expo-camera';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, Platform } from 'react-native';
import type { TwilioVideoProps, TwilioVideo as TwilioVideoType } from 'react-native-twilio-video-webrtc';

import { setCallKitHandlers, setCallKitMuted } from '@/call/callkit';
import { setRoomLeaver } from '@/call/room';
import { RING_TIMEOUT } from '@/call/system-call';
import { startCallService, stopCallService } from '@/modules/call-service';
import { requestCameraPermission } from '@/permissions';
import { type Call, callActive, callOptionsChanged, invitationJoined } from '@/store/call-slice';
import { endCall } from '@/store/call-thunks';
import { useAppDispatch } from '@/store/hooks';

// Alone in the room this long (s), the call ends: the other side left, or never joined
const AUTO_END_AFTER = 20;

// Our call before anyone has joined: a patient who answered on the lock screen says "accepted" at once and still has
// to unlock and enter the PIN, which their answer allows for the ringing time (`canJoinAnswer`), so we wait as long
const FIRST_JOIN_WAIT = RING_TIMEOUT / 1000;

// The hint that the call is about to end, this many seconds before it does
export const AUTO_END_HINT_BEFORE = 5;

// `videoTrackSid` only once the track is subscribed: Twilio's Android module attaches a track to a view when the
// view is created, so a view made for a track that's only published stays black. `isVideoEnabled`: their camera.
export type Remote = { sid: string; identity: string; videoTrackSid?: string; isVideoEnabled?: boolean };

export const hasVideo = (remote: Remote | undefined) => !!remote?.videoTrackSid && remote.isVideoEnabled !== false;

// Participant identities are `<username>###<country>###<name>`
export const displayName = (identity: string) => identity.split('###')[2] ?? '';

type RoomEvents = Pick<
  TwilioVideoProps,
  | 'onDataTrackMessageReceived'
  | 'onParticipantAddedVideoTrack'
  | 'onParticipantDisabledVideoTrack'
  | 'onParticipantEnabledVideoTrack'
  | 'onParticipantRemovedVideoTrack'
  | 'onRoomDidConnect'
  | 'onRoomDidDisconnect'
  | 'onRoomDidFailToConnect'
  | 'onRoomParticipantDidConnect'
  | 'onRoomParticipantDidDisconnect'
>;

// Registers how `finishCall` leaves the room (`setRoomLeaver`) while `ActiveCall` is mounted, so the disconnect
// happens before it unmounts
export function useTwilioRoom(call: Call) {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const twilio = useRef<TwilioVideoType>(null);
  const [remotes, setRemotes] = useState<Remote[]>([]);
  const [isAudioOn, setIsAudioOn] = useState(!call.options.isMuted);
  const [isVideoOn, setIsVideoOn] = useState(false);
  const [isSpeakerOn, setIsSpeakerOn] = useState(call.options.isSpeakerOn);
  const [caption, setCaption] = useState('');
  const connectedAt = useRef<number>(undefined);
  const aloneSince = useRef<number>(undefined);
  // Someone has been in the room with us: from then on, being alone means they left
  const hadRemotes = useRef(false);
  const isOutgoing = call.direction === 'outgoing';
  const [clock, setClock] = useState({ duration: 0, aloneFor: 0, endsIn: AUTO_END_AFTER, isWaitingForFirst: false });
  const isInviting = call.invitations.some((item) => item.status === 'ringing');
  const isInvitingRef = useRef(isInviting);

  useEffect(() => {
    isInvitingRef.current = isInviting;
  }, [isInviting]);

  useEffect(() => {
    if (!call.accessToken) {
      return;
    }

    let isCancelled = false;

    (async () => {
      const canUseCamera = call.options.isVideoOn && (await Camera.getCameraPermissionsAsync()).granted;

      if (isCancelled) {
        return;
      }

      twilio.current?.connect({
        accessToken: call.accessToken!,
        enableAudio: !call.options.isMuted,
        enableVideo: canUseCamera,
      });

      setIsVideoOn(canUseCamera);
      setCallKitMuted(call.options.isMuted);
    })();

    return () => {
      isCancelled = true;
    };
  }, [call.accessToken, call.options.isMuted, call.options.isVideoOn]);

  // How `finishCall` leaves the room, while this screen and the Twilio view are still there (ended by either side)
  useEffect(() => {
    setRoomLeaver(() => twilio.current?.disconnect());
    return () => {
      setRoomLeaver(undefined);
      stopCallService();
    };
  }, []);

  const isConnected = call.phase === 'active';

  useEffect(() => {
    if (!isConnected) {
      return;
    }

    const timer = setInterval(() => {
      const now = Date.now();
      const aloneFor = aloneSince.current ? Math.floor((now - aloneSince.current) / 1000) : 0;
      const isWaitingForFirst = isOutgoing && !hadRemotes.current;
      const limit = isWaitingForFirst ? FIRST_JOIN_WAIT : AUTO_END_AFTER;

      setClock({
        duration: Math.floor((now - (connectedAt.current ?? now)) / 1000),
        aloneFor,
        endsIn: limit - aloneFor,
        isWaitingForFirst,
      });

      if (aloneFor >= limit && !isInvitingRef.current) {
        dispatch(endCall());
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [dispatch, isConnected, isOutgoing]);

  // Participants who left. Their track events can still arrive after they disconnect (Android's module keeps
  // listening to them, and the web app unpublishes its camera as it hangs up), and must not list them again: that
  // kept a call with nobody in it going, with the auto end turned off.
  const leftSids = useRef(new Set<string>());
  // Who has been listed, kept apart from `remotes`, whose copy here is the last render's when several events arrive
  // together
  const listedSids = useRef(new Set<string>());

  const addRemote = (sid: string, identity: string, changes: Partial<Remote> = {}) => {
    if (leftSids.current.has(sid)) {
      return;
    }

    if (!listedSids.current.has(sid)) {
      listedSids.current.add(sid);
      // An invitee in the room has joined, whether or not their acceptance reached us
      dispatch(invitationJoined({ username: identity.split('###')[0] }));
    }

    setRemotes((current) => {
      const existing = current.find((remote) => remote.sid === sid);

      return existing
        ? current.map((remote) => (remote.sid === sid ? { ...remote, ...changes } : remote))
        : [...current, { sid, identity, ...changes }];
    });
  };

  // Only a participant already listed: the connect events always come before their track events
  const updateRemote = (sid: string, changes: Partial<Remote>) =>
    setRemotes((current) => current.map((remote) => (remote.sid === sid ? { ...remote, ...changes } : remote)));

  const removeRemote = (sid: string) => {
    leftSids.current.add(sid);
    setRemotes((current) => current.filter((remote) => remote.sid !== sid));
  };

  // The last one to leave ends the call for us too, unless someone invited may still join. From the current list
  // (an event handler can run with an older one when several arrive together), which also times being alone for the
  // auto end: set from the handlers, a stray event could stop that clock while nobody was left.
  useEffect(() => {
    if (remotes.length > 0) {
      hadRemotes.current = true;
      aloneSince.current = undefined;
      return;
    }

    if (!isConnected) {
      return;
    }

    aloneSince.current ??= Date.now();
    if (hadRemotes.current && !isInviting) {
      dispatch(endCall());
    }
  }, [dispatch, isConnected, isInviting, remotes.length]);

  const toggleAudio = async () => {
    const isEnabled = (await twilio.current?.setLocalAudioEnabled(!isAudioOn)) ?? isAudioOn;

    setIsAudioOn(isEnabled);
    setCallKitMuted(!isEnabled);
  };

  // iOS: muted or unmuted from the lock screen
  useEffect(() => {
    setCallKitHandlers({
      onMute: (muted) => {
        twilio.current?.setLocalAudioEnabled(!muted).then(setIsAudioOn);
      },
    });

    return () => setCallKitHandlers({ onMute: undefined });
  }, []);

  const setVideo = async (enabled: boolean) => {
    const isEnabled = (await twilio.current?.setLocalVideoEnabled(enabled)) ?? !enabled;

    setIsVideoOn(isEnabled);
    if (Platform.OS === 'ios' && isEnabled) {
      twilio.current?.publishLocalVideo();
    }
  };

  const toggleVideo = async () => {
    if (!isVideoOn && !(await requestCameraPermission())) {
      return;
    }

    await setVideo(!isVideoOn);
  };

  // A video call answered on the lock screen joined with the camera off (`joinWithPushToken`): it comes on once the
  // app is in the foreground, as if the call had been accepted in the app. Only the system prompt: a camera refused
  // for good stays off without a Settings dialog the patient didn't ask for.
  const isVideoDeferred = !!call.options.isVideoDeferred;

  useEffect(() => {
    if (!isConnected || !isVideoDeferred) {
      return;
    }

    const turnOn = async () => {
      dispatch(callOptionsChanged({ isVideoDeferred: false }));
      const current = await Camera.getCameraPermissionsAsync();
      const isGranted =
        current.granted || (current.canAskAgain && (await Camera.requestCameraPermissionsAsync()).granted);

      if (isGranted) {
        await setVideo(true);
      }
    };

    if (AppState.currentState === 'active') {
      turnOn();
      return;
    }

    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        turnOn();
      }
    });

    return () => subscription.remove();
  }, [dispatch, isConnected, isVideoDeferred]);

  const toggleSpeaker = () => {
    twilio.current?.toggleSoundSetup(!isSpeakerOn);
    setIsSpeakerOn(!isSpeakerOn);
  };

  const roomEvents: RoomEvents = {
    onDataTrackMessageReceived: ({ message }) => setCaption(message),
    onParticipantAddedVideoTrack: ({ participant, track }) =>
      addRemote(participant.sid, participant.identity, {
        videoTrackSid: track.trackSid,
        isVideoEnabled: track.enabled !== false,
      }),
    // Camera off / on (Android also sends these for a track published but not yet subscribed)
    onParticipantDisabledVideoTrack: ({ participant }) => updateRemote(participant.sid, { isVideoEnabled: false }),
    onParticipantEnabledVideoTrack: ({ participant }) => updateRemote(participant.sid, { isVideoEnabled: true }),
    onParticipantRemovedVideoTrack: ({ participant }) => updateRemote(participant.sid, { videoTrackSid: undefined }),
    onRoomDidConnect: ({ participants, localParticipant }) => {
      dispatch(callActive());
      connectedAt.current = Date.now();
      const others = participants.filter((participant) => participant.sid !== localParticipant.sid);

      others.forEach((participant) => addRemote(participant.sid, participant.identity));
      twilio.current?.toggleSoundSetup(isSpeakerOn);
      startCallService(t('call.in_progress'), call.peerName, call.isVideo || call.options.isVideoOn);
    },
    onRoomDidDisconnect: () => dispatch(endCall()),
    onRoomDidFailToConnect: () => dispatch(endCall()),
    onRoomParticipantDidConnect: ({ participant }) => addRemote(participant.sid, participant.identity),
    onRoomParticipantDidDisconnect: ({ participant }) => removeRemote(participant.sid),
  };

  return {
    twilio,
    roomEvents,
    remotes,
    isConnected,
    isInviting,
    clock,
    caption,
    isAudioOn,
    isVideoOn,
    isSpeakerOn,
    toggleAudio,
    toggleVideo,
    toggleSpeaker,
  };
}
