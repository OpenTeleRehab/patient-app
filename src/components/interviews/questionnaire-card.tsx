import { Icon, Text, useTheme } from '@rneui/themed';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { FontWeight, Spacing } from '@/constants/theme';
import { makeStyles } from '@/theme/make-styles';
import type { ScreeningQuestionnaire } from '@/types/screening-questionnaire';

type Props = {
  questionnaire: ScreeningQuestionnaire;
  pendingCount: number;
  hasHistory: boolean;
  onStart: () => void;
  onHistory: () => void;
};

export function QuestionnaireCard({ questionnaire, pendingCount, hasHistory, onStart, onHistory }: Props) {
  const { t } = useTranslation();
  const styles = useStyles();
  const { theme } = useTheme();
  const questionCount =
    questionnaire.total_question ??
    questionnaire.sections.reduce((count, section) => count + section.questions.length, 0);
  const questionCountText = `${questionCount} ${t('activity.questions').toLocaleLowerCase()}`;
  const pendingText =
    pendingCount > 1 ? `${t('common.sync_pending')} (${pendingCount})` : pendingCount ? t('common.sync_pending') : '';

  return (
    <View style={styles.card}>
      <View
        accessible
        accessibilityLabel={[
          questionnaire.title,
          questionnaire.description,
          questionCountText,
          pendingText,
          hasHistory ? '' : t('phc.interview.no_history'),
        ]
          .filter(Boolean)
          .join(', ')}
        style={styles.top}
      >
        <View style={styles.iconTile}>
          <Icon color={theme.colors.primary} name="assignment" size={26} type="material" />
        </View>
        <View style={styles.text}>
          <Text style={styles.title}>{questionnaire.title}</Text>
          {!!questionnaire.description && <Text style={styles.description}>{questionnaire.description}</Text>}
          <View style={styles.meta}>
            <Text style={styles.metaText}>{questionCountText}</Text>
            {pendingCount > 0 && (
              <View style={styles.metaItem}>
                <Icon color={theme.colors.warning} name="cloud-upload" size={16} type="material" />
                <Text style={[styles.metaText, styles.pending]}>{pendingText}</Text>
              </View>
            )}
            {!hasHistory && (
              <View style={styles.metaItem}>
                <Icon color={theme.colors.grey} name="history" size={16} type="material" />
                <Text style={[styles.metaText, styles.noHistory]}>{t('phc.interview.no_history')}</Text>
              </View>
            )}
          </View>
        </View>
      </View>

      {/* One row that stretches both to the taller one's height, so they line up when a label wraps */}
      <View style={styles.actions}>
        <CardAction
          solid
          accessibilityLabel={`${t('phc.interview')}: ${questionnaire.title}`}
          color={theme.colors.primary}
          icon="add"
          title={t('phc.interview')}
          onPress={onStart}
        />
        {hasHistory ? (
          <CardAction
            accessibilityLabel={`${t('phc.interview_history_list')}: ${questionnaire.title}`}
            color={theme.colors.primary}
            icon="history"
            title={t('phc.interview_history_list')}
            onPress={onHistory}
          />
        ) : null}
      </View>
    </View>
  );
}

// Filled or outlined with the same border, radius and padding, so a pair matches exactly
function CardAction({
  title,
  icon,
  color,
  solid,
  accessibilityLabel,
  onPress,
}: {
  title: string;
  icon: string;
  color: string;
  solid?: boolean;
  accessibilityLabel: string;
  onPress: () => void;
}) {
  const styles = useStyles();
  const { theme } = useTheme();
  const textColor = solid ? theme.colors.white : color;

  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.action,
        { borderColor: color },
        solid && { backgroundColor: color },
        pressed && styles.pressed,
      ]}
      onPress={onPress}
    >
      <Icon color={textColor} name={icon} size={20} type="material" />
      <Text maxFontSizeMultiplier={1.4} style={[styles.actionTitle, { color: textColor }]}>
        {title}
      </Text>
    </Pressable>
  );
}

const useStyles = makeStyles((theme) => ({
  card: {
    backgroundColor: theme.colors.white,
    borderColor: theme.colors.inputBackground,
    borderRadius: 12,
    borderWidth: 1,
    elevation: 1,
    gap: Spacing.three,
    padding: Spacing.three,
    shadowColor: '#000000',
    shadowOffset: { height: 1, width: 0 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
  },
  top: {
    flexDirection: 'row',
    gap: 12,
  },
  iconTile: {
    alignItems: 'center',
    backgroundColor: '#E6F1FA',
    borderRadius: 10,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  text: {
    flex: 1,
    gap: Spacing.one,
  },
  title: {
    color: theme.colors.text,
    fontSize: 16,
    fontWeight: FontWeight.bold,
  },
  description: {
    color: theme.colors.placeholder,
    fontSize: 14,
  },
  meta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.three,
    marginTop: Spacing.one,
  },
  metaItem: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: Spacing.one,
  },
  metaText: {
    color: theme.colors.placeholder,
    fontSize: 13,
  },
  noHistory: {
    color: theme.colors.grey,
  },
  pending: {
    color: theme.colors.warning,
    flexShrink: 1,
  },
  actions: {
    alignItems: 'stretch',
    flexDirection: 'row',
    gap: Spacing.two,
  },
  action: {
    alignItems: 'center',
    borderRadius: 8,
    borderWidth: 2,
    flex: 1,
    flexDirection: 'row',
    gap: Spacing.one,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.two,
  },
  actionTitle: {
    flexShrink: 1,
    fontSize: 14,
    fontWeight: FontWeight.semibold,
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.7,
  },
}));
