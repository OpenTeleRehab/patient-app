const ENTITIES: Record<string, string> = {
  '&nbsp;': ' ',
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
};

// Block ends become breaks, so headings and list items don't run into the next sentence
export function htmlToText(html: string): string {
  return html
    .replace(/<\s*(br|\/p|\/div|\/li|\/h[1-6])\s*\/?>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&(nbsp|amp|lt|gt|quot|apos|#39);/g, (entity) => ENTITIES[entity] ?? entity)
    .replace(/&#(\d+);/g, (_match, code: string) => String.fromCharCode(Number(code)));
}

// Also split at the Khmer and CJK full stops and at line breaks, so each utterance stays under the speech engine's
// input limit
export function toSentences(text: string): string[] {
  return text
    .split(/(?<=[.?!។。！？])\s+|\n+/u)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}
