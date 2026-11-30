import { useEffect, useRef } from 'react';
import { BackHandler } from 'react-native';

// Android's back button closes what's open (a bottom sheet) instead of leaving the screen behind it, which the sheet
// library doesn't do itself. The latest listener runs first, so a sheet opened over another closes alone.
export function useCloseOnBack(isOpen: boolean, close: () => void) {
  // The latest `close`, so an inline callback doesn't re-register the listener (and move it ahead of a sheet opened
  // later) on every render
  const closeRef = useRef(close);

  useEffect(() => {
    closeRef.current = close;
  }, [close]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      closeRef.current();

      return true;
    });

    return () => subscription.remove();
  }, [isOpen]);
}
