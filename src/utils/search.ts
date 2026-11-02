// Case- and accent-insensitive ("cote" finds "Côte d'Ivoire"); Khmer and other scripts are compared as they are
const normalizeSearch = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

// True when any of the texts contains the query; an empty query matches everything
export const matchesSearch = (query: string, ...texts: (string | null | undefined)[]) => {
  const search = normalizeSearch(query);

  return !search || texts.some((text) => !!text && normalizeSearch(text).includes(search));
};
