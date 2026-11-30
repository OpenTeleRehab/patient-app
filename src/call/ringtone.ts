import { type AudioPlayer, createAudioPlayer, setAudioModeAsync } from 'expo-audio';

import { reportError } from '@/errors/report-error';

// Generated tones (no licensed sound): a two-note chime for an incoming call, the standard ringback (425 Hz, 1 s on
// and 4 s off) while our own call waits for an answer
const SOUNDS = {
  incoming: require('@/assets/sounds/ringtone.wav'),
  outgoing: require('@/assets/sounds/ringback.wav'),
};

let player: AudioPlayer | undefined;
// Bumped by every start and stop, so a start still setting up after a stop doesn't begin ringing
let generation = 0;

// Only for ringing in the app: the system call screen rings by itself
export async function startRingtone(kind: keyof typeof SOUNDS) {
  stopRingtone();
  const current = ++generation;

  try {
    await setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'doNotMix' });
    if (current !== generation) {
      return;
    }

    player = createAudioPlayer(SOUNDS[kind]);
    player.loop = true;
    player.play();
  } catch (error) {
    // A call without its ring is still a call
    reportError(error, { source: 'ringtone' });
  }
}

// Stops the ring. The audio mode stays as it is: the call may be starting, and on iOS its session (set up for
// CallKit) mustn't be switched back to playback only; `restoreAppAudio` does that once the call is over.
export function stopRingtone() {
  generation += 1;
  if (!player) {
    return;
  }

  player.pause();
  player.remove();
  player = undefined;
}

export function restoreAppAudio() {
  setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'mixWithOthers' }).catch(() => undefined);
}
