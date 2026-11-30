import type { Therapist } from '@/types/therapist';

export function careProviderName(id: number, ...lists: Therapist[][]): string {
  const person = lists.flat().findLast((item) => item.id === Number(id));

  return person ? `${person.last_name} ${person.first_name}` : '';
}
