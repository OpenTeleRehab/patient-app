import { Slider, Text, useTheme } from '@rneui/themed';
import { Image } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { WheelPicker } from '@/components/wheel-picker';
import { FontWeight, Spacing } from '@/constants/theme';
import { useAppSelector } from '@/store/hooks';
import { selectProfile } from '@/store/user-slice';
import { makeStyles } from '@/theme/make-styles';

const painImage = (level: number) => {
  if (level < 3) return require('@/assets/images/activities/quacker-pain-1.png');
  if (level < 5) return require('@/assets/images/activities/quacker-pain-2.png');
  if (level < 7) return require('@/assets/images/activities/quacker-pain-3.png');
  if (level < 9) return require('@/assets/images/activities/quacker-pain-4.png');
  return require('@/assets/images/activities/quacker-pain-5.png');
};

function StepHeading({ step, question, description }: { step?: string; question: string; description?: string }) {
  const { t } = useTranslation();
  const styles = useStyles();

  return (
    <View style={styles.heading}>
      {!!step && <Text style={styles.step}>{t('activity.step', { step }).toUpperCase()}</Text>}
      <Text accessibilityRole="header" style={styles.question}>
        {question}
      </Text>
      {!!description && <Text style={styles.description}>{description}</Text>}
    </View>
  );
}

type ScaleProps = {
  value: number;
  onChange: (value: number) => void;
  step?: string;
  disabled?: boolean;
};

type ScaleInputProps = ScaleProps & {
  question: string;
  description?: string;
  lowLabel: string;
  highLabel: string;
  image?: number;
};

function ScaleInput({
  value,
  onChange,
  step,
  disabled,
  question,
  description,
  lowLabel,
  highLabel,
  image,
}: ScaleInputProps) {
  const styles = useStyles();
  const { theme } = useTheme();
  const change = (by: number) => onChange(Math.min(Math.max(value + by, 0), 10));

  return (
    <View>
      <StepHeading description={description} question={question} step={step} />
      {image !== undefined && <Image contentFit="contain" source={image} style={styles.duck} />}
      <View
        accessible
        accessibilityActions={disabled ? [] : [{ name: 'increment' }, { name: 'decrement' }]}
        accessibilityLabel={question}
        accessibilityRole="adjustable"
        accessibilityState={{ disabled: !!disabled }}
        accessibilityValue={{ min: 0, max: 10, now: value }}
        onAccessibilityAction={(event) => change(event.nativeEvent.actionName === 'increment' ? 1 : -1)}
      >
        <Text style={styles.scaleValue}>{value}</Text>
        <Slider
          allowTouchTrack={!disabled}
          disabled={disabled}
          maximumTrackTintColor={theme.colors.inputBackground}
          maximumValue={10}
          minimumTrackTintColor={theme.colors.primary}
          minimumValue={0}
          step={1}
          thumbStyle={styles.thumb}
          thumbTintColor={theme.colors.primary}
          trackStyle={styles.track}
          value={value}
          onValueChange={(next) => onChange(Math.round(next))}
        />
        <View style={styles.ends}>
          <Text style={styles.end}>{lowLabel}</Text>
          <Text style={[styles.end, styles.endRight]}>{highLabel}</Text>
        </View>
      </View>
    </View>
  );
}

export function PainLevelInput(props: ScaleProps) {
  const { t } = useTranslation();
  const isKidTheme = !!useAppSelector(selectProfile)?.kid_theme;

  return (
    <ScaleInput
      {...props}
      description={t('activity.pain_level.description')}
      highLabel={t('activity.pain_level.worst_paint')}
      image={isKidTheme ? painImage(props.value) : undefined}
      lowLabel={t('activity.pain_level.no_paint')}
      question={t('activity.pain_level.question')}
    />
  );
}

export function SatisfactionInput(props: ScaleProps) {
  const { t } = useTranslation();

  return (
    <ScaleInput
      {...props}
      highLabel={t('activity.satisfaction_level.extreme_satisfaction')}
      lowLabel={t('activity.satisfaction_level.no_satisfaction')}
      question={t('activity.goal.detail.question')}
    />
  );
}

type SetsRepsProps = {
  sets: number;
  reps: number;
  onChange: (values: { sets: number; reps: number }) => void;
  recommendedSets?: number;
  recommendedReps?: number;
  step?: string;
  disabled?: boolean;
};

export function SetsRepsInput({
  sets,
  reps,
  onChange,
  recommendedSets,
  recommendedReps,
  step,
  disabled,
}: SetsRepsProps) {
  const { t } = useTranslation();
  const styles = useStyles();

  return (
    <View>
      <StepHeading
        description={t('activity.sets_reps.completed_description')}
        question={t('activity.sets_reps.completed_label')}
        step={step}
      />
      <View style={styles.steppers}>
        <WheelPicker
          disabled={disabled}
          label={t('activity.sets')}
          recommended={recommendedSets}
          recommendedLabel={t('activity.sets_reps.recommend', { number: recommendedSets ?? 0 })}
          value={sets}
          onChange={(value) => onChange({ sets: value, reps })}
        />
        <WheelPicker
          disabled={disabled}
          label={t('activity.reps')}
          recommended={recommendedReps}
          recommendedLabel={t('activity.sets_reps.recommend', { number: recommendedReps ?? 0 })}
          value={reps}
          onChange={(value) => onChange({ sets, reps: value })}
        />
      </View>
    </View>
  );
}

const useStyles = makeStyles((theme) => ({
  heading: {
    alignItems: 'center',
    gap: Spacing.two,
    marginBottom: Spacing.four,
  },
  step: {
    color: theme.colors.textSecondary,
    fontWeight: FontWeight.bold,
    letterSpacing: 1,
  },
  question: {
    color: theme.colors.text,
    fontSize: 22,
    fontWeight: FontWeight.bold,
    textAlign: 'center',
  },
  description: {
    color: theme.colors.text,
    textAlign: 'center',
  },
  duck: {
    alignSelf: 'center',
    height: 180,
    marginBottom: Spacing.three,
    width: 220,
  },
  scaleValue: {
    color: theme.colors.primary,
    fontSize: 32,
    fontWeight: FontWeight.bold,
    textAlign: 'center',
  },
  thumb: {
    height: 28,
    width: 28,
  },
  track: {
    borderRadius: 3,
    height: 6,
  },
  ends: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  end: {
    color: theme.colors.text,
    flexShrink: 1,
  },
  endRight: {
    textAlign: 'right',
  },
  steppers: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
}));
