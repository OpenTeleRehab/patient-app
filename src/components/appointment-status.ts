import type { Colors } from '@rneui/themed';

export type AppointmentStatusTone = 'pending' | 'accepted' | 'declined';

// Chip text and fill, for patients' and health workers' cards. Pending is amber, as pending referrals: it may need an
// answer. Accepted and declined are filled, with white text (4.7:1 on primary, 4.6:1 on `errorAccent`): primary text
// on a light blue tint falls under 4.5:1 at 13 px
export const appointmentStatusColors = (
  colors: Colors,
): Record<AppointmentStatusTone, { color: string; tint: string }> => ({
  pending: { color: colors.warning, tint: colors.warningTint },
  accepted: { color: colors.white, tint: colors.primary },
  declined: { color: colors.white, tint: colors.errorAccent },
});
