import type { TFunction } from 'i18next';

type Completion = 'synced' | 'queued' | undefined;

export const completionIcon = (completion: Completion, color = '#FFFFFF', size = 20) =>
  completion ? { type: 'material', name: completion === 'queued' ? 'cloud-upload' : 'check', color, size } : undefined;

// "Sync Pending" in words too, not only by the icon
export const completedTitle = (title: string, completion: Completion, t: TFunction) =>
  completion === 'queued' ? `${title} · ${t('common.sync_pending')}` : title;
