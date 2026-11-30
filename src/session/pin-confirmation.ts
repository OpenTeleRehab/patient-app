// Changing the PIN starts by confirming the current one (Confirm PIN), which lets the Change PIN screen open for a
// few minutes. Kept in memory only: an app restart, or leaving and coming back later, asks again.
const VALID_FOR_MS = 5 * 60 * 1000;

let confirmedAt: number | undefined;

export function markPinConfirmed() {
  confirmedAt = Date.now();
}

export function isPinConfirmed() {
  return confirmedAt !== undefined && Date.now() - confirmedAt < VALID_FOR_MS;
}

export function clearPinConfirmation() {
  confirmedAt = undefined;
}
