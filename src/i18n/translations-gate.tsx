import { type PropsWithChildren, useEffect, useState } from 'react';

import { SplashView } from '@/components/animated-icon';
import { TranslationsUnavailable } from '@/i18n/translations-unavailable';
import { useGetTranslationsQuery } from '@/store/api/translation-api';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { cachedMessagesApplied, selectLanguageId, selectMessages } from '@/store/translation-slice';

// Holds the app until there's text to show: saved messages, or the first response. If that request fails with
// nothing saved, it shows a retry screen instead of opening every screen with translation keys.
export function TranslationsGate({ children }: PropsWithChildren) {
  const dispatch = useAppDispatch();
  const languageId = useAppSelector(selectLanguageId);
  const messages = useAppSelector(selectMessages);
  const hasMessages = Object.keys(messages).length > 0;
  // `currentData` belongs to this language only (`data` would still hold the previous language's)
  const { currentData, isError, isFetching, refetch } = useGetTranslationsQuery(languageId);
  // Kept while a retry runs, so the retry screen stays (with a spinner) instead of going back to the splash
  const [hasFailed, setHasFailed] = useState(false);

  if (isError && !hasFailed) {
    setHasFailed(true);
  }

  // A fresh response reaches the slice through `matchFulfilled`; a cached one (switching back to a language
  // within a minute) has to be applied here, or the previous language's text stays
  useEffect(() => {
    if (currentData && currentData !== messages) {
      dispatch(cachedMessagesApplied({ languageId, messages: currentData }));
    }
  }, [currentData, languageId, messages, dispatch]);

  // `currentData` lets an empty response through: it can't get any better by waiting
  if (!hasMessages && !currentData) {
    return hasFailed ? <TranslationsUnavailable isRetrying={isFetching} onRetry={refetch} /> : <SplashView />;
  }

  return children;
}
