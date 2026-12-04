import { Stack } from 'expo-router';
import { type PropsWithChildren, type ReactNode, useEffect, useRef } from 'react';
import {
  type HostInstance,
  Platform,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Spacing } from '@/constants/theme';
import { useKeyboardHeight } from '@/hooks/use-keyboard-height';
import { makeStyles } from '@/theme/make-styles';

type ScreenLayoutProps = PropsWithChildren<{
  header: ReactNode;
  centered?: boolean;
  footer?: ReactNode;
  // For screens that step through pages of content: a change starts the new page at its top
  scrollToTopKey?: number;
}>;

const FOCUS_MARGIN = Spacing.four;

// The keyboard is handled by its height, not KeyboardAvoidingView: Android apps are edge-to-edge, so the window no
// longer shrinks for it, and KeyboardAvoidingView's position maths left the end of long forms under it.
export function ScreenLayout({ header, centered, footer, scrollToTopKey, children }: ScreenLayoutProps) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const keyboardHeight = useKeyboardHeight();
  // How much of the screen's bottom the keyboard covers: Android reports it without the navigation bar under it
  const keyboardOverlap = keyboardHeight ? keyboardHeight + (Platform.OS === 'android' ? insets.bottom : 0) : 0;
  const scroll = useRef<ScrollViewInstance>(null);
  const content = useRef<HostInstance>(null);
  const scrollY = useRef(0);
  const viewportHeight = useRef(0);
  const hasFooter = !!footer;

  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [scrollToTopKey]);

  useEffect(() => {
    if (!keyboardOverlap) {
      return;
    }

    const timer = setTimeout(() => {
      const input = TextInput.State.currentlyFocusedInput();
      const container = content.current;

      if (!input || !container) {
        return;
      }

      input.measureLayout(container, (_x, y, _width, height) => {
        // With a footer, the page already ends above the keyboard; without, it runs under it
        const visibleHeight = viewportHeight.current - (hasFooter ? 0 : keyboardOverlap);
        const fieldBottom = y + height + FOCUS_MARGIN;

        if (fieldBottom > scrollY.current + visibleHeight) {
          scroll.current?.scrollTo({ y: fieldBottom - visibleHeight, animated: true });
        }
      });
    }, 100);

    return () => clearTimeout(timer);
  }, [hasFooter, keyboardOverlap]);

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      {header}
      <ScrollView
        ref={scroll}
        contentContainerStyle={[styles.page, { paddingBottom: footer ? 0 : keyboardOverlap || insets.bottom }]}
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={16}
        style={styles.scroll}
        onLayout={(event) => {
          viewportHeight.current = event.nativeEvent.layout.height;
        }}
        onScroll={(event) => {
          scrollY.current = event.nativeEvent.contentOffset.y;
        }}
      >
        <View ref={content} style={[styles.content, centered && styles.centered]}>
          {children}
        </View>
      </ScrollView>
      {footer ? (
        <View style={[styles.footer, { paddingBottom: (keyboardOverlap || insets.bottom) + Spacing.three }]}>
          {footer}
        </View>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((theme) => ({
  footer: {
    backgroundColor: theme.colors.white,
    borderTopColor: '#E6E8EA',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
  },
  container: {
    backgroundColor: theme.colors.white,
    flex: 1,
  },
  scroll: {
    backgroundColor: theme.colors.white,
  },
  page: {
    flexGrow: 1,
  },
  content: {
    padding: Spacing.three,
  },
  centered: {
    alignItems: 'center',
  },
}));
