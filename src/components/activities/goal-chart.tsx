import { Text, useTheme } from '@rneui/themed';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, type ScrollViewInstance, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';

import { FontWeight, Spacing } from '@/constants/theme';
import { makeStyles } from '@/theme/make-styles';

export type GoalPoint = { label: number; value: number | null };

const HEIGHT = 180;
const TOP = 12;
const BOTTOM = 28;
const LEFT = 28;
const MIN_STEP = 36;
const plotHeight = HEIGHT - TOP - BOTTOM;
const y = (value: number) => TOP + plotHeight - (value / 10) * plotHeight;
// SVG text doesn't follow the system font size: scaled by hand, with the app's 1.4 cap
const MAX_FONT_SCALE = 1.4;
const GRID = [0, 2, 4, 6, 8, 10];

type GoalChartProps = {
  points: GoalPoint[];
  unit: 'day' | 'week';
  // The point of the day / week on screen, scrolled into view: a long plan's ratings are often past the first days
  focusIndex: number;
};

export function GoalChart({ points, unit, focusIndex }: GoalChartProps) {
  const { t } = useTranslation();
  const scroll = useRef<ScrollViewInstance>(null);
  const viewportWidth = useRef(0);
  const hasScrolled = useRef(false);
  const styles = useStyles();
  const { theme } = useTheme();
  const { fontScale, width: windowWidth } = useWindowDimensions();
  const labelSize = 11 * Math.min(fontScale, MAX_FONT_SCALE);
  const rated = points.filter((point): point is { label: number; value: number } => point.value !== null);

  if (!rated.length) {
    return null;
  }

  const unitLabel = t(unit === 'day' ? 'common.day' : 'common.week');
  // A short plan spreads out to fill the page's width; a long one keeps the minimum and scrolls
  const step = Math.max(MIN_STEP, (windowWidth - Spacing.three * 2 - LEFT) / points.length);
  const x = (index: number) => step / 2 + index * step;
  const width = points.length * step;
  // Broken at days / weeks not rated, so a line never suggests a rating that wasn't given
  const segments = points.reduce<string[][]>(
    (lines, point, index) => {
      if (point.value === null) {
        if (lines[lines.length - 1].length) lines.push([]);
      } else {
        lines[lines.length - 1].push(`${x(index)},${y(point.value)}`);
      }

      return lines;
    },
    [[]],
  );

  // Once, when the viewport is known: Android ignores scrollTo before layout
  const scrollToFocus = () => {
    if (hasScrolled.current || !viewportWidth.current) return;
    hasScrolled.current = true;
    const target = x(focusIndex) - viewportWidth.current / 2;

    scroll.current?.scrollTo({ x: Math.max(0, Math.min(target, width - viewportWidth.current)), animated: false });
  };

  return (
    <View
      accessible
      accessibilityLabel={`${t('activity.goal.satisfaction')}: ${rated
        .map((point) => `${unitLabel} ${point.label}, ${point.value}`)
        .join('; ')}`}
      style={styles.container}
    >
      <Text style={styles.title}>{t('activity.goal.satisfaction')}</Text>
      <View style={styles.plot}>
        {/* The scale stays in place while the days scroll */}
        <Svg height={HEIGHT} width={LEFT}>
          {GRID.map((value) => (
            <SvgText
              key={value}
              fill={theme.colors.textSecondary}
              fontSize={labelSize}
              textAnchor="end"
              x={LEFT - 6}
              y={y(value) + labelSize / 3}
            >
              {value}
            </SvgText>
          ))}
        </Svg>
        <ScrollView
          ref={scroll}
          horizontal
          showsHorizontalScrollIndicator={false}
          onContentSizeChange={scrollToFocus}
          onLayout={(event) => {
            viewportWidth.current = event.nativeEvent.layout.width;
            scrollToFocus();
          }}
        >
          <Svg height={HEIGHT} width={width}>
            {GRID.map((value) => (
              <Line key={value} stroke={theme.colors.fieldBorder} x1={0} x2={width} y1={y(value)} y2={y(value)} />
            ))}
            {points.map((point, index) => (
              <SvgText
                key={point.label}
                fill={theme.colors.textSecondary}
                fontSize={labelSize}
                fontWeight={index === focusIndex ? FontWeight.bold : FontWeight.regular}
                textAnchor="middle"
                x={x(index)}
                y={HEIGHT - 8}
              >
                {point.label}
              </SvgText>
            ))}
            {segments.map((segment) =>
              segment.length > 1 ? (
                <Polyline
                  key={segment[0]}
                  fill="none"
                  points={segment.join(' ')}
                  stroke={theme.colors.primary}
                  strokeWidth={3}
                />
              ) : null,
            )}
            {points.map((point, index) =>
              point.value === null ? null : (
                <Circle key={point.label} cx={x(index)} cy={y(point.value)} fill={theme.colors.primary} r={4} />
              ),
            )}
          </Svg>
        </ScrollView>
      </View>
      <Text style={styles.axis}>{unitLabel}</Text>
    </View>
  );
}

const useStyles = makeStyles((theme) => ({
  container: {
    gap: Spacing.two,
  },
  title: {
    color: theme.colors.text,
    fontSize: 16,
    fontWeight: FontWeight.bold,
  },
  plot: {
    flexDirection: 'row',
  },
  axis: {
    color: theme.colors.textSecondary,
    textAlign: 'center',
  },
}));
