export type StaticPage = {
  id: number;
  title: string;
  // HTML
  content: string;
  platform: string;
  url: string;
  file_id?: number | null;
  file?: { id: number; fileName?: string; fileType?: string; [key: string]: unknown } | null;
  private?: boolean | number;
  background_color?: string | null;
  text_color?: string | null;
  auto_translated?: boolean | number;
};
