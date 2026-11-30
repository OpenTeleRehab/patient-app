import { Button, Icon, Text, useTheme } from '@rneui/themed';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AccessibilityInfo,
  FlatList,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';

import { FontWeight, Spacing } from '@/constants/theme';
import { formatLocalIsoDate } from '@/store/api/date-params';
import { makeStyles } from '@/theme/make-styles';

type DayStripProps = {
  selectedDate: string;
  onSelect: (date: string) => void;
  markedDates: Set<string>;
  locale?: string;
};

const VISIBLE_DAYS = 7;
const RANGE_DAYS = 730;
const CENTER = Math.floor(VISIBLE_DAYS / 2);
const DAY_MS = 24 * 60 * 60 * 1000;

const fromIso = (value: string) => {
  const [year, month, day] = value.split('-').map(Number);

  return new Date(year, month - 1, day);
};

const addDays = (date: Date, days: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

// Rounded: a daylight-saving change makes one day 23 or 25 hours long
const daysBetween = (from: Date, to: Date) => Math.round((to.getTime() - from.getTime()) / DAY_MS);

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

// Hermes may not implement `formatRange`; the fallback builds the same three forms
function monthRange(first: Date, last: Date, locale?: string) {
  const options = { month: 'long', year: 'numeric' } as const;
  const format = new Intl.DateTimeFormat(locale, options);

  if (typeof format.formatRange === 'function') {
    return format.formatRange(first, last);
  }

  if (first.getFullYear() !== last.getFullYear()) {
    return `${format.format(first)} – ${format.format(last)}`;
  }

  if (first.getMonth() !== last.getMonth()) {
    return `${first.toLocaleDateString(locale, { month: 'long' })} / ${format.format(last)}`;
  }

  return format.format(first);
}

export function DayStrip({ selectedDate, onSelect, markedDates, locale }: DayStripProps) {
  const { t } = useTranslation();
  const styles = useStyles();
  const today = formatLocalIsoDate();
  const list = useRef<FlatList<string>>(null);
  const [width, setWidth] = useState(0);
  const dayWidth = width / VISIBLE_DAYS;

  // Fixed, so list indexes don't shift when the date changes at midnight
  const [start] = useState(() => addDays(fromIso(today), -RANGE_DAYS));
  const days = useMemo(
    () => Array.from({ length: RANGE_DAYS * 2 + 1 }, (_, index) => formatLocalIsoDate(addDays(start, index))),
    [start],
  );
  const lastFirstIndex = days.length - VISIBLE_DAYS;
  const indexOf = (iso: string) => clamp(daysBetween(start, fromIso(iso)), 0, days.length - 1);
  const selectedIndex = indexOf(selectedDate);

  // Also kept in a ref: the scroll-into-view effect reads it without re-running on every scroll
  const [firstIndex, setFirstIndex] = useState(() => clamp(selectedIndex - CENTER, 0, lastFirstIndex));
  const firstIndexRef = useRef(firstIndex);
  const onScrollEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!dayWidth) {
      return;
    }

    const index = clamp(Math.round(event.nativeEvent.contentOffset.x / dayWidth), 0, lastFirstIndex);

    firstIndexRef.current = index;
    setFirstIndex(index);
  };

  // Scrolls the strip so the day at `index` is the first one in view
  const scrollStripTo = useCallback(
    (index: number) => {
      if (!dayWidth) {
        return;
      }

      const first = clamp(index, 0, lastFirstIndex);

      firstIndexRef.current = first;
      setFirstIndex(first);
      list.current?.scrollToIndex({ index: first, animated: true });
    },
    [dayWidth, lastFirstIndex],
  );

  useEffect(() => {
    const first = firstIndexRef.current;

    if (selectedIndex < first || selectedIndex >= first + VISIBLE_DAYS) {
      scrollStripTo(selectedIndex - CENTER);
    }
  }, [scrollStripTo, selectedIndex]);

  // Always centred, even when today is already selected or still in view (the effect only scrolls a selected day
  // that's out of view)
  const showToday = () => {
    scrollStripTo(indexOf(today) - CENTER);
    onSelect(today);
  };

  // The arrows keep focus, so the day they selected is said aloud
  const moveDay = (step: number) => {
    const day = addDays(fromIso(selectedDate), step);
    const iso = formatLocalIsoDate(day);

    // Page the strip by the same number of days, so the selected day keeps its place on screen
    scrollStripTo(firstIndexRef.current + step);
    onSelect(iso);
    AccessibilityInfo.announceForAccessibility(
      [
        day.toLocaleDateString(locale, { dateStyle: 'full' }),
        !markedDates.has(iso) && t('activity.no.task.for.this.day'),
      ]
        .filter(Boolean)
        .join(', '),
    );
  };

  const heading = monthRange(fromIso(days[firstIndex]), fromIso(days[firstIndex + VISIBLE_DAYS - 1]), locale);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.month}>
          {heading}
        </Text>
        <Button
          buttonStyle={styles.todayButton}
          hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
          size="sm"
          title={t('common.today')}
          titleStyle={styles.todayTitle}
          type="outline"
          onPress={showToday}
        />
      </View>

      <View style={styles.strip}>
        <DayArrow direction="previous" onPress={() => moveDay(-VISIBLE_DAYS)} />
        <View style={styles.viewport} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
          {dayWidth > 0 && (
            <FlatList
              ref={list}
              horizontal
              data={days}
              decelerationRate="fast"
              getItemLayout={(_, index) => ({ length: dayWidth, offset: dayWidth * index, index })}
              initialNumToRender={VISIBLE_DAYS * 3}
              initialScrollIndex={firstIndex}
              keyExtractor={(iso) => iso}
              renderItem={({ item: iso }) => (
                <Day
                  isMarked={markedDates.has(iso)}
                  iso={iso}
                  isSelected={iso === selectedDate}
                  isToday={iso === today}
                  locale={locale}
                  width={dayWidth}
                  onPress={() => onSelect(iso)}
                />
              )}
              showsHorizontalScrollIndicator={false}
              snapToInterval={dayWidth}
              windowSize={5}
              onMomentumScrollEnd={onScrollEnd}
              onScrollEndDrag={onScrollEnd}
            />
          )}
        </View>
        <DayArrow direction="next" onPress={() => moveDay(VISIBLE_DAYS)} />
      </View>
    </View>
  );
}

type DayProps = {
  iso: string;
  isSelected: boolean;
  isToday: boolean;
  isMarked: boolean;
  locale?: string;
  width: number;
  onPress: () => void;
};

function Day({ iso, isSelected, isToday, isMarked, locale, width, onPress }: DayProps) {
  const { t } = useTranslation();
  const styles = useStyles();
  const day = fromIso(iso);
  const isWeekend = day.getDay() === 0 || day.getDay() === 6;
  const textStyle = [isWeekend && styles.weekendText, isSelected && styles.selectedText];

  return (
    <View style={{ width }}>
      <Pressable
        // The dot and outline said in words, for screen readers
        accessibilityLabel={[
          day.toLocaleDateString(locale, { dateStyle: 'full' }),
          isToday && t('common.today'),
          !isMarked && t('activity.no.task.for.this.day'),
        ]
          .filter(Boolean)
          .join(', ')}
        accessibilityRole="button"
        accessibilityState={{ selected: isSelected }}
        style={[styles.day, isWeekend && styles.weekend, isToday && styles.today, isSelected && styles.selected]}
        onPress={onPress}
      >
        <Text style={[styles.dayName, ...textStyle]}>{day.toLocaleDateString(locale, { weekday: 'short' })}</Text>
        <Text style={[styles.dayNumber, ...textStyle]}>{day.getDate()}</Text>
        <View style={[styles.dot, isMarked && (isSelected ? styles.dotOnSelected : styles.dotMarked)]} />
      </Pressable>
    </View>
  );
}

// Narrow so the days keep their width on small phones; hitSlop keeps the touch area at 44 px
function DayArrow({ direction, onPress }: { direction: 'previous' | 'next'; onPress: () => void }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const { theme } = useTheme();

  return (
    <Pressable
      // They move a week, not a day: "Previous, Week" rather than a bare "Previous"
      accessibilityLabel={`${t(direction === 'previous' ? 'common.previous' : 'common.next')}, ${t('common.week')}`}
      accessibilityRole="button"
      hitSlop={{ left: 6, right: 6 }}
      style={({ pressed }) => [styles.arrow, pressed && styles.arrowPressed]}
      onPress={onPress}
    >
      <Icon
        color={theme.colors.text}
        name={direction === 'previous' ? 'chevron-left' : 'chevron-right'}
        size={28}
        type="material"
      />
    </Pressable>
  );
}

const useStyles = makeStyles((theme) => ({
  container: {
    backgroundColor: theme.colors.white,
    borderBottomColor: theme.colors.inputBackground,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingBottom: Spacing.two,
    paddingHorizontal: Spacing.two,
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    minHeight: 48,
  },
  strip: {
    flexDirection: 'row',
  },
  viewport: {
    flex: 1,
  },
  arrow: {
    alignItems: 'center',
    borderRadius: 8,
    justifyContent: 'center',
    width: 32,
  },
  arrowPressed: {
    backgroundColor: theme.colors.fieldBackground,
  },
  month: {
    color: theme.colors.text,
    flex: 1,
    fontSize: 16,
    fontWeight: FontWeight.bold,
    paddingHorizontal: Spacing.two,
  },
  todayButton: {
    borderRadius: 6,
    borderWidth: 1.5,
    // Sized to its label instead of the theme's 44 px; hitSlop (8 above and below) keeps the touch target at 44 px
    minHeight: 0,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  todayTitle: {
    fontSize: 14,
  },
  day: {
    alignItems: 'center',
    backgroundColor: theme.colors.fieldBackground,
    borderColor: 'transparent',
    borderWidth: 2,
    justifyContent: 'center',
    minHeight: 64,
    paddingVertical: Spacing.one,
  },
  // A light tint, not solid red, so the day text keeps 6.4:1 contrast
  weekend: {
    backgroundColor: '#FCE3E3',
  },
  weekendText: {
    color: '#A4161A',
  },
  today: {
    borderColor: theme.colors.primary,
  },
  selected: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  dayName: {
    color: theme.colors.text,
    fontSize: 12,
    textAlign: 'center',
    textTransform: 'uppercase',
  },
  dayNumber: {
    color: theme.colors.text,
    fontSize: 18,
    fontWeight: FontWeight.bold,
    textAlign: 'center',
  },
  selectedText: {
    color: theme.colors.white,
  },
  dot: {
    // Not half the size: Android snaps the 6 dp to whole pixels but not the radius, which left the dot squarish
    borderRadius: 999,
    height: 6,
    width: 6,
  },
  dotMarked: {
    backgroundColor: theme.colors.primary,
  },
  dotOnSelected: {
    backgroundColor: theme.colors.white,
  },
}));
