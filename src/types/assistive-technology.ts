export type AssistiveTechnology = {
  id: number;
  name: string;
  description?: string | null;
  file?: { id: number; fileName?: string } | null;
};
