import { CheckBox, Slider, Text, useTheme } from '@rneui/themed';
import { Image } from 'expo-image';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Pressable, View } from 'react-native';

import { TextField } from '@/components/text-field';
import { RadioIcons } from '@/constants/rneui';
import { FontWeight, Spacing } from '@/constants/theme';
import { getQuestionnaireFileUrl } from '@/store/api/screening-questionnaire-api';
import { makeStyles } from '@/theme/make-styles';
import type { QuestionnaireFile, ScreeningQuestion, ScreeningQuestionOption } from '@/types/screening-questionnaire';

type Props = {
  question: ScreeningQuestion;
  value: unknown;
  onChange?: (value: unknown) => void;
  error?: string;
  disabled?: boolean;
};

// Same URL and disk cache as the list's download, so it shows offline
function QuestionnaireImage({ file, small }: { file: QuestionnaireFile; small?: boolean }) {
  const styles = useStyles();

  return (
    <Image
      accessibilityIgnoresInvertColors
      cachePolicy="disk"
      contentFit="contain"
      source={{ uri: getQuestionnaireFileUrl(file) }}
      style={small ? styles.optionImage : styles.picture}
    />
  );
}

type RatingInputProps = {
  label: string;
  option?: ScreeningQuestionOption;
  value: number | null;
  onChange: (value: number) => void;
  disabled?: boolean;
};

function RatingInput({ label, option, value, onChange, disabled }: RatingInputProps) {
  const { t } = useTranslation();
  const styles = useStyles();
  const { theme } = useTheme();
  const min = option?.min ?? 0;
  const max = option?.max ?? 10;
  const notes =
    option?.min_note || option?.max_note
      ? `${min} - ${option?.min_note ?? ''} | ${max} - ${option?.max_note ?? ''}`
      : '';
  // Only an interview saved without an answer has none
  const change = (by: number) => onChange(value === null ? min : Math.min(Math.max(value + by, min), max));
  const scaleName = t('common.level_of_difficulty');

  return (
    <View
      accessible
      accessibilityActions={disabled ? [] : [{ name: 'increment' }, { name: 'decrement' }]}
      accessibilityHint={notes || undefined}
      accessibilityLabel={`${label}, ${scaleName}`}
      accessibilityRole="adjustable"
      accessibilityState={{ disabled: !!disabled }}
      accessibilityValue={value === null ? undefined : { min, max, now: value }}
      style={styles.rating}
      onAccessibilityAction={(event) => change(event.nativeEvent.actionName === 'increment' ? 1 : -1)}
    >
      <Text style={styles.ratingScale}>{scaleName}</Text>
      <Slider
        allowTouchTrack={!disabled}
        disabled={disabled}
        maximumTrackTintColor={theme.colors.inputBackground}
        maximumValue={max}
        minimumTrackTintColor={theme.colors.primary}
        minimumValue={min}
        step={1}
        style={styles.ratingSlider}
        thumbProps={{
          children: <Text style={styles.ratingValue}>{value ?? ''}</Text>,
        }}
        thumbStyle={styles.ratingThumb}
        thumbTintColor={theme.colors.primary}
        trackStyle={styles.ratingTrack}
        value={value ?? min}
        onSlidingComplete={(next) => onChange(Math.round(next))}
        onValueChange={(next) => onChange(Math.round(next))}
      />
      {!!notes && <Text style={styles.ratingNotes}>{notes}</Text>}
    </View>
  );
}

export function ScreeningQuestionView({ question, value, onChange, error, disabled }: Props) {
  const { t } = useTranslation();
  const styles = useStyles();
  const type = question.question_type;

  // Announced on both platforms (a live region is Android only); also when the screen opens on an invalid question
  useEffect(() => {
    if (error && type !== 'open-text' && type !== 'open-number') {
      AccessibilityInfo.announceForAccessibility(error);
    }
  }, [error, type]);

  const options = question.options ?? [];
  const selected = Array.isArray(value) ? (value as number[]) : [];
  const isTextInput = type === 'open-text' || type === 'open-number';
  // Read-only and unanswered: "Enter your answer" would read as a prompt
  const placeholder = disabled ? undefined : t('activity.enter_your_answer');
  // The asterisk is only seen; screen readers hear "required"
  const title = question.mandatory ? `${question.question_text}, ${t('common.required')}` : question.question_text;
  const change = (next: unknown) => onChange?.(next);
  const choose = (optionId: number) =>
    change(
      type === 'radio'
        ? [optionId]
        : selected.includes(optionId)
          ? selected.filter((id) => id !== optionId)
          : [...selected, optionId],
    );

  return (
    <View style={styles.container}>
      {!!question.file && <QuestionnaireImage file={question.file} />}
      <Text accessibilityLabel={title} accessibilityRole="header" style={[styles.title, !!error && styles.titleError]}>
        {question.question_text}
        {!!question.mandatory && <Text style={styles.required}> *</Text>}
      </Text>

      {type === 'note' && !!options[0]?.option_text && <Text style={styles.note}>{options[0].option_text}</Text>}

      {(type === 'radio' || type === 'checkbox') && (
        <View accessibilityRole={type === 'radio' ? 'radiogroup' : undefined} style={styles.options}>
          {options.map((option) => {
            const checked = selected.includes(option.id);

            return (
              <View key={option.id}>
                <CheckBox
                  checked={checked}
                  title={option.option_text}
                  {...(type === 'radio' ? RadioIcons : {})}
                  accessibilityRole={type === 'radio' ? 'radio' : 'checkbox'}
                  accessibilityState={{ checked, disabled: !!disabled }}
                  containerStyle={[styles.choice, checked && styles.choiceChecked]}
                  disabled={disabled}
                  textStyle={styles.choiceText}
                  onPress={() => choose(option.id)}
                />
                {!!option.file && (
                  // The checkbox above is what screen readers use
                  <Pressable
                    accessibilityElementsHidden
                    disabled={disabled}
                    importantForAccessibility="no-hide-descendants"
                    style={disabled ? styles.disabled : null}
                    onPress={() => choose(option.id)}
                  >
                    <QuestionnaireImage small file={option.file} />
                  </Pressable>
                )}
              </View>
            );
          })}
        </View>
      )}

      {isTextInput ? (
        <TextField
          accessibilityLabel={title}
          disabled={disabled}
          errorMessage={error}
          inputStyle={type === 'open-text' ? styles.textArea : undefined}
          keyboardType={type === 'open-number' ? 'numeric' : 'default'}
          multiline={type === 'open-text'}
          placeholder={placeholder}
          renderErrorMessage={!!error}
          value={typeof value === 'string' || typeof value === 'number' ? String(value) : ''}
          onChangeText={(text) => change(type === 'open-number' ? text.replace(/[^\d.]/g, '') : text)}
        />
      ) : null}

      {type === 'rating' && (
        <RatingInput
          disabled={disabled}
          label={title}
          option={options[0]}
          value={typeof value === 'number' ? value : null}
          onChange={change}
        />
      )}

      {/* Text fields show and announce their own error */}
      {!!error && !isTextInput && (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      )}
    </View>
  );
}

const RATING_THUMB = 28;
// Wider than the thumb, centred over it: "100" fits at 1.4× text
const RATING_VALUE_WIDTH = 64;

const useStyles = makeStyles((theme) => ({
  container: {
    gap: 10,
  },
  picture: {
    height: 150,
    width: '100%',
  },
  optionImage: {
    height: 110,
    marginBottom: Spacing.two,
    width: '100%',
  },
  disabled: {
    opacity: 0.6,
  },
  title: {
    color: theme.colors.text,
    fontSize: 16,
    fontWeight: FontWeight.semibold,
  },
  titleError: {
    color: theme.colors.error,
  },
  required: {
    color: theme.colors.error,
  },
  note: {
    color: theme.colors.text,
    fontSize: 15,
  },
  options: {
    gap: Spacing.one,
  },
  choice: {
    borderColor: theme.colors.fieldBorder,
    borderRadius: 8,
    borderWidth: 1,
    justifyContent: 'center',
    marginBottom: Spacing.one,
    marginLeft: 0,
    marginRight: 0,
    minHeight: 48,
    padding: Spacing.two,
  },
  choiceChecked: {
    borderColor: theme.colors.primary,
  },
  choiceText: {
    flexShrink: 1,
  },
  textArea: {
    minHeight: 88,
    paddingVertical: Spacing.two,
    textAlignVertical: 'top',
  },
  rating: {
    gap: Spacing.two,
  },
  ratingScale: {
    color: theme.colors.text,
    fontSize: 16,
    fontWeight: FontWeight.bold,
  },
  ratingSlider: {
    // Room for the number above the thumb, also at 1.4× text
    marginTop: Spacing.five,
  },
  ratingValue: {
    bottom: '100%',
    color: theme.colors.primary,
    fontSize: 20,
    fontWeight: FontWeight.bold,
    left: (RATING_THUMB - RATING_VALUE_WIDTH) / 2,
    marginBottom: Spacing.one,
    position: 'absolute',
    textAlign: 'center',
    width: RATING_VALUE_WIDTH,
  },
  ratingThumb: {
    height: RATING_THUMB,
    width: RATING_THUMB,
  },
  ratingTrack: {
    borderRadius: 3,
    height: 6,
  },
  ratingNotes: {
    color: theme.colors.text,
    textAlign: 'center',
  },
  error: {
    color: theme.colors.error,
    fontSize: 12,
  },
}));
