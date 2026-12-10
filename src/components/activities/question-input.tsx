import { CheckBox, Text } from '@rneui/themed';
import { Image } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { TextField } from '@/components/text-field';
import { RadioIcons } from '@/constants/rneui';
import { FontWeight, Spacing } from '@/constants/theme';
import { getApiRequest } from '@/store/api/base-query';
import { useAppSelector } from '@/store/hooks';
import { makeStyles } from '@/theme/make-styles';
import type { Question } from '@/types/activity';

export type AnswerValue = number | number[] | string | null;

type Props = {
  question: Question;
  value: AnswerValue | undefined;
  onChange: (value: AnswerValue) => void;
  error?: string;
  disabled?: boolean;
  required?: boolean;
};

export const isAnswered = (value: AnswerValue | undefined) =>
  Array.isArray(value) ? value.length > 0 : typeof value === 'string' ? value.trim() !== '' : value != null;

// An open number must be from 0 to the first answer's threshold; empty is allowed
export const isNumberAnswerValid = (question: Question, value: AnswerValue | undefined) => {
  if (question.type !== 'open-number' || typeof value !== 'string' || value.trim() === '') {
    return true;
  }

  const number = Number(value);
  const threshold = question.answers[0]?.threshold;

  return !Number.isNaN(number) && number >= 0 && (threshold == null || number <= threshold);
};

export function questionSpeech(question: Question, value: AnswerValue | undefined, t: (key: string) => string) {
  const texts = [question.title];
  const choices = question.type === 'multiple' || question.type === 'checkbox';

  if (choices) {
    texts.push(...question.answers.map((answer) => answer.description));
  }

  if (isAnswered(value)) {
    if (choices) {
      const ids = Array.isArray(value) ? value : [value];

      texts.push(
        t('tts.question.selected'),
        ...question.answers.filter((answer) => ids.includes(answer.id)).map((answer) => answer.description),
      );
    } else {
      texts.push(t('tts.question.answered'), String(value));
    }
  }

  return texts;
}

export function QuestionInput({ question, value, onChange, error, disabled, required }: Props) {
  const { t } = useTranslation();
  const styles = useStyles();
  const fileBaseUrl = useAppSelector((state) => getApiRequest('admin', state).baseUrl);
  // Read-only and unanswered: "Enter your answer" would read as a prompt
  const placeholder = disabled ? undefined : t('activity.enter_your_answer');

  const toggle = (id: number) => {
    const selected = Array.isArray(value) ? value : [];

    onChange(selected.includes(id) ? selected.filter((item) => item !== id) : [...selected, id]);
  };

  return (
    <View style={styles.container}>
      {!!question.file && !!fileBaseUrl && (
        <Image
          accessibilityIgnoresInvertColors
          contentFit="contain"
          source={{ uri: `${fileBaseUrl}/file/${question.file.id}` }}
          style={styles.picture}
        />
      )}
      <Text
        // "Required" in words: the red star alone isn't read meaningfully
        accessibilityLabel={required ? `${question.title}, ${t('common.required')}` : undefined}
        accessibilityRole="header"
        style={styles.title}
      >
        {question.title}
        {required ? <Text style={styles.required}> *</Text> : null}
      </Text>

      {(question.type === 'multiple' || question.type === 'checkbox') && (
        <View accessibilityRole={question.type === 'multiple' ? 'radiogroup' : undefined}>
          {question.answers.map((answer) => {
            const checked = Array.isArray(value) ? value.includes(answer.id) : value === answer.id;

            return (
              <CheckBox
                key={answer.id}
                checked={checked}
                title={answer.description}
                {...(question.type === 'multiple' ? RadioIcons : {})}
                accessibilityRole={question.type === 'multiple' ? 'radio' : 'checkbox'}
                accessibilityState={{ checked, disabled: !!disabled }}
                containerStyle={[styles.choice, checked && styles.choiceChecked]}
                disabled={disabled}
                textStyle={styles.choiceText}
                onPress={() => (question.type === 'multiple' ? onChange(answer.id) : toggle(answer.id))}
              />
            );
          })}
        </View>
      )}

      {(question.type === 'open-number' || question.type === 'open-text') && (
        <TextField
          accessibilityLabel={question.title}
          disabled={disabled}
          errorMessage={error}
          inputStyle={question.type === 'open-text' ? styles.textArea : undefined}
          keyboardType={question.type === 'open-number' ? 'numeric' : 'default'}
          maxLength={question.type === 'open-number' ? 15 : 255}
          multiline={question.type === 'open-text'}
          placeholder={placeholder}
          value={typeof value === 'string' || typeof value === 'number' ? String(value) : ''}
          onChangeText={onChange}
        />
      )}
    </View>
  );
}

const useStyles = makeStyles((theme) => ({
  container: {
    gap: Spacing.three,
  },
  // Room for a few lines, written from the top rather than centred
  textArea: {
    minHeight: 88,
    paddingVertical: Spacing.two,
    textAlignVertical: 'top',
  },
  picture: {
    height: 200,
    width: '100%',
  },
  title: {
    color: theme.colors.text,
    fontSize: 18,
    fontWeight: FontWeight.bold,
  },
  required: {
    color: theme.colors.error,
  },
  choice: {
    borderColor: theme.colors.fieldBorder,
    borderRadius: 8,
    borderWidth: 1,
    marginBottom: Spacing.two,
    minHeight: 48,
    justifyContent: 'center',
    padding: Spacing.two,
  },
  choiceChecked: {
    borderColor: theme.colors.primary,
  },
  choiceText: {
    flexShrink: 1,
  },
}));
