import type { RootState } from '@/store';
import { selectProfile } from '@/store/user-slice';

// Offline work belongs to the account that queued it (`owner_id`) and is sent only with that account's session:
// on a shared phone, someone else signing in must not send it as theirs. It stays queued until its owner signs in.
// Items without an owner (migrated from installs whose profile wasn't saved) go with whoever syncs.
export const isOwnWork = (ownerId: number | null | undefined, state: RootState) =>
  ownerId == null || ownerId === selectProfile(state)?.id;

export const selectQueueOwnerId = (state: RootState) => selectProfile(state)?.id;

// The owner is local bookkeeping, not part of the request body
export const withoutOwner = <T extends { owner_id?: number }>({ owner_id: _owner, ...item }: T) => item;
