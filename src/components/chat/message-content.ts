import type { TFunction } from 'i18next';

import type { ChatMessage } from '@/types/chat';

export const isCallMessage = (message: ChatMessage) => message.text.startsWith('jitsi_call');

export function describeMessage(message: ChatMessage, t: TFunction) {
  const kind = message.file?.kind ?? message.localFile?.kind;

  if (isCallMessage(message)) {
    const isMissed = message.text.endsWith('_missed') || message.text.endsWith('_busy');

    return {
      text: t(message.text),
      icon: isMissed ? 'phone-missed' : message.text.includes('video') ? 'videocam' : 'call',
      isMissed,
    };
  }

  if (kind && !message.text) {
    return { text: t('chat_attachment.title'), icon: kind === 'video' ? 'videocam' : 'photo', isMissed: false };
  }

  return { text: message.text, icon: kind ? (kind === 'video' ? 'videocam' : 'photo') : undefined, isMissed: false };
}
