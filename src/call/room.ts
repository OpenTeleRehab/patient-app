// Registered by `ActiveCall` and called by `finishCall` before the call screen closes: from its unmount cleanup the
// ref to the Twilio view is already cleared, so the disconnect never reached Twilio and the call went on.
let leave: (() => void) | undefined;

export function setRoomLeaver(leaver: (() => void) | undefined) {
  leave = leaver;
}

export function leaveRoom() {
  const leaver = leave;

  leave = undefined;
  leaver?.();
}
