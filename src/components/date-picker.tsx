import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Dialog, Text, useTheme } from '@rneui/themed';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, View } from 'react-native';

import { DialogButtons } from '@/components/dialog-buttons';
import { Spacing } from '@/constants/theme';
import { makeStyles } from '@/theme/make-styles';

type DatePickerOptions = {
  // The iOS dialog's heading
  title: string;
  mode?: 'date' | 'time';
  minimumDate?: Date;
  maximumDate?: Date;
};

// The system picker, without a field around it: Android's dialog, or on iOS ours with the inline calendar (render
// `dialog`). `DateField` uses it, and anything else that picks a date from a button.
export function useDatePicker({ title, mode = 'date', minimumDate, maximumDate }: DatePickerOptions) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const styles = useStyles();
  const [draft, setDraft] = useState<Date>();
  const onPickedRef = useRef<(picked: Date) => void>(undefined);

  const open = (initial: Date, onPicked: (picked: Date) => void) => {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: initial,
        mode,
        // The fields show 12 h times with AM / PM; without this the clock follows the phone's 24 h setting
        is24Hour: false,
        minimumDate,
        maximumDate,
        onValueChange: (_event, picked) => onPicked(picked),
      });

      return;
    }

    onPickedRef.current = onPicked;
    setDraft(initial);
  };

  const close = () => setDraft(undefined);

  const dialog =
    Platform.OS === 'ios' ? (
      <Dialog isVisible={!!draft} overlayStyle={styles.overlay} onBackdropPress={close} onRequestClose={close}>
        <Text h4 accessibilityRole="header" h4Style={styles.title}>
          {title}
        </Text>
        {draft ? (
          // The native picker sizes itself (the calendar is about 320 pt wide) whatever its container, so it's centred
          // here and the dialog leaves it the full width
          <View style={styles.picker}>
            <DateTimePicker
              accentColor={theme.colors.primary}
              display={mode === 'time' ? 'spinner' : 'inline'}
              maximumDate={maximumDate}
              minimumDate={minimumDate}
              mode={mode}
              textColor={theme.colors.text}
              // The dialog is always white: a dark variant would draw white text on it
              themeVariant="light"
              value={draft}
              onValueChange={(_event, picked) => setDraft(picked)}
            />
          </View>
        ) : null}
        <View style={styles.actions}>
          <DialogButtons
            cancel={{ title: t('common.cancel'), onPress: close }}
            confirm={{
              title: t('common.done'),
              onPress: () => {
                if (draft) {
                  onPickedRef.current?.(draft);
                }

                close();
              },
            }}
          />
        </View>
      </Dialog>
    ) : null;

  return { open, dialog };
}

const useStyles = makeStyles((theme) => ({
  // RNE's Dialog is 75% wide with 20 px padding (about 250 pt inside on most iPhones), which cut the calendar off
  overlay: {
    width: '94%',
    maxWidth: 420,
    borderRadius: 12,
    paddingHorizontal: 0,
    paddingVertical: Spacing.four,
  },
  title: {
    color: theme.colors.text,
    fontSize: 20,
    marginBottom: Spacing.two,
    paddingHorizontal: Spacing.four,
    textAlign: 'center',
  },
  picker: {
    alignItems: 'center',
  },
  actions: {
    marginTop: Spacing.three,
    paddingHorizontal: Spacing.four,
  },
}));
