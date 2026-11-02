// Incoming calls already rung, in the app or on the system call screen (or answered there): each rings once, so one
// just declined doesn't ring again from a room's last message before its "missed" status arrives. Moving a call
// still ringing on the system call screen into the app (`ringWaitingCall`) isn't ringing it again.
export const rungCallIds = new Set<string>();
