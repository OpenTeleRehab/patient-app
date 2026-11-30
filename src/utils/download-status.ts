// expo-file-system rejects a download with only a message: "Unable to download a file: HTTP 401" on Android,
// "…: response has status 401" on iOS. The status decides whether a re-login can fix it.
export function downloadFailureStatus(message: string): number | undefined {
  const match = /\b(?:HTTP|status:?)\s+(\d{3})\b/.exec(message);

  return match ? Number(match[1]) : undefined;
}
