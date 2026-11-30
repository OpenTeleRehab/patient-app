import { Icon, Text, useTheme } from '@rneui/themed';
import { Image } from 'expo-image';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { ProgressRing } from '@/components/home/progress-ring';
import { FontWeight, Spacing } from '@/constants/theme';
import { useCanSync } from '@/session/use-session';
import { useEnableKidThemeMutation } from '@/store/api/user-api';
import { useAppSelector } from '@/store/hooks';
import { selectProfile } from '@/store/user-slice';
import { makeStyles } from '@/theme/make-styles';

const PREVIEW_HEIGHT = 72;

// Two tiles with a picture of what each theme looks like (the Home progress ring, or Quacker the duck), rather than
// an on/off switch: the choice is visible without reading
export function KidThemePicker() {
  const styles = useStyles();
  const { theme } = useTheme();
  const { t } = useTranslation();
  const canSync = useCanSync();
  const profile = useAppSelector(selectProfile);
  const [enableKidTheme] = useEnableKidThemeMutation();
  // The value being saved, shown until the server answers; the `user` slice then holds the saved profile
  const [pending, setPending] = useState<boolean>();
  const isKidTheme = pending ?? !!profile?.kid_theme;
  const isSaving = pending !== undefined;
  // Saving needs the server; one change at a time
  const isDisabled = !canSync || isSaving;

  const choose = async (value: boolean) => {
    if (value === isKidTheme || isDisabled) {
      return;
    }

    setPending(value);
    try {
      await enableKidTheme(value ? 1 : 0).unwrap();
    } catch {
      // Reported by the endpoint's showError
    } finally {
      setPending(undefined);
    }
  };

  const tile = (value: boolean) => {
    const isSelected = value === isKidTheme;
    const label = t(value ? 'common.theme.kid' : 'common.theme.standard');

    return (
      <Pressable
        accessibilityLabel={label}
        accessibilityRole="radio"
        accessibilityState={{ checked: isSelected, disabled: isDisabled, busy: isSaving && isSelected }}
        disabled={isDisabled}
        style={({ pressed }) => [
          styles.tile,
          isSelected && styles.tileSelected,
          pressed && styles.pressed,
          !canSync && styles.offline,
        ]}
        onPress={() => choose(value)}
      >
        <View style={styles.preview}>
          {value ? (
            <Image
              contentFit="cover"
              source={require('@/assets/images/activities/quacker-goal.png')}
              style={styles.duck}
            />
          ) : (
            <ProgressRing
              color={theme.colors.white}
              percentage={60}
              size={52}
              strokeWidth={6}
              trackColor="rgba(255, 255, 255, 0.3)"
            />
          )}
          {isSaving && isSelected ? (
            <View style={styles.saving}>
              <ActivityIndicator color={theme.colors.primary} />
            </View>
          ) : null}
        </View>
        <View style={styles.footer}>
          <Text numberOfLines={2} style={[styles.label, isSelected && styles.labelSelected]}>
            {label}
          </Text>
          {/* With the border, so the choice isn't shown by colour alone */}
          <Icon
            color={isSelected ? theme.colors.primary : theme.colors.controlBorder}
            name={isSelected ? 'check-circle' : 'radio-button-unchecked'}
            size={20}
            type="material"
          />
        </View>
      </Pressable>
    );
  };

  return (
    <View style={styles.container}>
      <View accessibilityRole="radiogroup" style={styles.tiles}>
        {tile(false)}
        {tile(true)}
      </View>
    </View>
  );
}

const useStyles = makeStyles((theme) => ({
  container: {
    gap: Spacing.two,
    marginBottom: Spacing.three,
    marginHorizontal: Spacing.three,
  },
  tiles: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  tile: {
    backgroundColor: theme.colors.white,
    borderColor: theme.colors.controlBorder,
    borderRadius: 12,
    borderWidth: 2,
    flex: 1,
    overflow: 'hidden',
  },
  // The tick and the bold label also mark it, so the choice isn't shown by colour alone
  tileSelected: {
    borderColor: theme.colors.primary,
  },
  pressed: {
    opacity: 0.8,
  },
  offline: {
    opacity: 0.6,
  },
  preview: {
    alignItems: 'center',
    backgroundColor: theme.colors.primary,
    height: PREVIEW_HEIGHT,
    justifyContent: 'center',
  },
  duck: {
    height: PREVIEW_HEIGHT,
    width: '100%',
  },
  saving: {
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.7)',
    bottom: 0,
    justifyContent: 'center',
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  footer: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: Spacing.one,
    justifyContent: 'space-between',
    minHeight: 44,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
  },
  label: {
    color: theme.colors.text,
    flexShrink: 1,
    fontSize: 15,
  },
  labelSelected: {
    fontWeight: FontWeight.bold,
  },
}));
