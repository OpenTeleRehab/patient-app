// The name a chat push carries as its `title` (`notifyRecipient`)
export const pushSenderName = ({ last_name, first_name }: { last_name: string; first_name: string }) =>
  `${last_name} ${first_name}`;
