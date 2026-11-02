// Timers and guards shared by the call thunks. Kept in objects so each module can set them (a module's `let` can't
// be reassigned from another).

export const callTimers: {
  // The ringing time: the caller gives up (our call is marked missed), or an incoming call stops ringing here if the
  // caller's "missed" never arrives (their app closed or lost the connection)
  ring: ReturnType<typeof setTimeout> | undefined;
  notice: ReturnType<typeof setTimeout> | undefined;
} = { ring: undefined, notice: undefined };

// Each invitation's ringing time, by its message id
export const invitationTimers = new Map<string, ReturnType<typeof setTimeout>>();

// A start or an answer waiting on permission prompts: a second tap meanwhile is ignored rather than calling or
// connecting twice. The answer is keyed on the room, not the message: the caller starting again during the prompts
// gives the call a new message id, and keyed on that a second run got through and prompted again.
export const callGuards: { isStartingCall: boolean; acceptingRid: string | undefined } = {
  isStartingCall: false,
  acceptingRid: undefined,
};

// How long "busy" or "missed" stays on our ringing screen, and a notice on the call screen
export const UNANSWERED_SHOWN_FOR = 3000;
export const NOTICE_SHOWN_FOR = 4000;

export const stopRinging = () => {
  clearTimeout(callTimers.ring);
  callTimers.ring = undefined;
};
