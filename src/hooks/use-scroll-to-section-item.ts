import { useCallback, useEffect, useRef } from 'react';
import type { SectionList } from 'react-native';

// `key` names what's scrolled to: the list goes to it once, not again when a reload moves it
type ScrollTarget = { key: unknown; sectionIndex: number; itemIndex: number };

const RETRY_DELAY = 100;
const MAX_RETRIES = 10;

// Scrolls a section list to the item at `target` once it's set. Cards have no fixed height, so the list can't reach
// one it hasn't drawn yet: it goes near it by the average height, which draws it, and tries again.
export function useScrollToSectionItem<Item, Section>(target: ScrollTarget | undefined) {
  const list = useRef<SectionList<Item, Section>>(null);
  const latest = useRef(target);
  const scrolledKey = useRef<unknown>(undefined);
  const retries = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const key = target?.key;

  // Before the effect below, so a retry goes where the item is now
  useEffect(() => {
    latest.current = target;
  });

  const scroll = useCallback(() => {
    const position = latest.current;

    if (position) {
      scrolledKey.current = position.key;
      // The section's header is its index 0
      list.current?.scrollToLocation({
        animated: false,
        itemIndex: position.itemIndex + 1,
        sectionIndex: position.sectionIndex,
        viewPosition: 0.5,
      });
    }
  }, []);

  useEffect(() => {
    if (key === undefined || key === scrolledKey.current) {
      return;
    }

    retries.current = 0;
    // After the list has laid out its first cards (it's a new one when the tab changed for this item)
    timer.current = setTimeout(scroll, RETRY_DELAY);

    return () => clearTimeout(timer.current);
  }, [key, scroll]);

  const onScrollToIndexFailed = useCallback(
    (info: { index: number; averageItemLength: number }) => {
      if (retries.current >= MAX_RETRIES) {
        return;
      }

      retries.current += 1;
      list.current?.getScrollResponder()?.scrollTo({ animated: false, y: info.averageItemLength * info.index });
      clearTimeout(timer.current);
      timer.current = setTimeout(scroll, RETRY_DELAY);
    },
    [scroll],
  );

  return { list, onScrollToIndexFailed };
}
