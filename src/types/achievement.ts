export type Achievement = {
  // Translation keys
  title: string;
  subtitle: string;
  // Path on the patient API
  icon: string;
  obtained: boolean;
  max_streak_number: number;
  init_streak_number: number;
};
