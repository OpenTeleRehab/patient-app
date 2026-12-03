import FontAwesome from '@expo/vector-icons/FontAwesome';
import {
  BottomSheetBackdrop,
  type BottomSheetBackdropProps,
  BottomSheetFlatList,
  BottomSheetModal,
  BottomSheetTextInput,
} from '@gorhom/bottom-sheet';
import { Icon, Text, useTheme } from '@rneui/themed';
import { useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AccessibilityInfo,
  type HostInstance,
  Keyboard,
  Pressable,
  type StyleProp,
  type TextInputInstance,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useFieldStyles } from '@/components/field-styles';
import { TextField } from '@/components/text-field';
import { FieldRadius, FontWeight, PlaceholderFontSize, Spacing } from '@/constants/theme';
import { useCloseOnBack } from '@/hooks/use-close-on-back';
import { makeStyles } from '@/theme/make-styles';
import { matchesSearch } from '@/utils/search';

export type SelectOption<T extends string | number> = {
  value: T;
  label: string;
  inputLabel?: string;
};

type SelectFieldProps<T extends string | number> = {
  value: T | undefined;
  options: SelectOption<T>[];
  onChange: (value: T) => void;
  accessibilityLabel?: string;
  label?: string;
  required?: boolean;
  errorMessage?: string;
  containerStyle?: StyleProp<ViewStyle>;
  disabled?: boolean;
  title?: string;
  placeholder?: string;
  searchable?: boolean;
  sheetHeight?: number;
};

const SEARCH_THRESHOLD = 10;
const DEFAULT_SHEET_HEIGHT = 0.6;
const SEARCHABLE_SHEET_HEIGHT = 0.85;
const MAX_FONT_SCALE = 1.4;

const renderBackdrop = (props: BottomSheetBackdropProps) => (
  <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} pressBehavior="close" />
);

export function SelectField<T extends string | number>({
  value,
  options,
  onChange,
  accessibilityLabel,
  label,
  required,
  errorMessage,
  containerStyle,
  disabled,
  title = accessibilityLabel ?? label,
  placeholder,
  searchable = options.length > SEARCH_THRESHOLD,
  sheetHeight = searchable ? SEARCHABLE_SHEET_HEIGHT : DEFAULT_SHEET_HEIGHT,
}: SelectFieldProps<T>) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const styles = useStyles();
  const fieldStyles = useFieldStyles();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const sheet = useRef<BottomSheetModal>(null);
  const heading = useRef<HostInstance>(null);
  const searchInput = useRef<TextInputInstance>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const selected = options.find((option) => option.value === value);

  const visibleOptions = useMemo(() => {
    return options.filter((option) => matchesSearch(query, option.label, option.inputLabel));
  }, [options, query]);

  const close = useCallback(() => sheet.current?.dismiss(), []);

  useCloseOnBack(isOpen, close);

  const select = (option: SelectOption<T>) => {
    close();
    onChange(option.value);
  };

  const noResults = t('common.no_results');

  const sheetHeader = (
    <View accessibilityViewIsModal style={styles.sheet}>
      <View style={styles.header}>
        <View ref={heading} accessible accessibilityRole="header" style={styles.titleWrap}>
          <Text numberOfLines={2} style={styles.title}>
            {title}
          </Text>
        </View>
        <Icon
          accessibilityLabel={t('common.close')}
          accessibilityRole="button"
          color={theme.colors.text}
          containerStyle={styles.iconButton}
          name="close"
          type="material"
          onPress={close}
        />
      </View>

      {searchable ? (
        <View style={styles.search}>
          <Icon
            accessibilityElementsHidden
            color={theme.colors.grey}
            importantForAccessibility="no-hide-descendants"
            name="search"
            size={22}
            type="material"
          />
          <BottomSheetTextInput
            ref={searchInput as never}
            accessibilityLabel={t('common.search')}
            autoCapitalize="none"
            autoCorrect={false}
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            placeholder={t('common.search')}
            placeholderTextColor={theme.colors.placeholder}
            returnKeyType="search"
            style={[styles.searchInput, !query && styles.searchPlaceholder]}
            value={query}
            onChangeText={setQuery}
          />
          {!!query && (
            <Icon
              accessibilityLabel={t('common.clear')}
              accessibilityRole="button"
              color={theme.colors.grey}
              containerStyle={styles.iconButton}
              name="cancel"
              size={20}
              type="material"
              onPress={() => {
                setQuery('');
                searchInput.current?.focus();
              }}
            />
          )}
        </View>
      ) : null}
    </View>
  );

  return (
    <>
      <Pressable
        // Read as "<field>, <value>": the name says what's chosen here, the value what is chosen
        accessibilityLabel={[accessibilityLabel ?? label, required && t('common.required')].filter(Boolean).join(', ')}
        accessibilityRole="button"
        accessibilityState={{ disabled: !!disabled, expanded: isOpen }}
        // The drawn field (with its error line) is hidden from screen readers, so the error goes in the value
        accessibilityValue={{ text: [selected?.label ?? placeholder, errorMessage].filter(Boolean).join(', ') }}
        disabled={disabled}
        onPress={() => {
          // A keyboard left open by the field before would push the sheet up and hide the options
          Keyboard.dismiss();
          setIsOpen(true);
          sheet.current?.present();
        }}
      >
        {({ pressed }) => (
          // The Pressable takes the taps and is what screen readers see; the TextField only draws the field
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none">
            <TextField
              containerStyle={containerStyle}
              disabled={disabled}
              editable={false}
              errorMessage={errorMessage}
              inputContainerStyle={!disabled && (pressed || isOpen) ? fieldStyles.boxFocused : null}
              label={label}
              placeholder={placeholder}
              renderErrorMessage={!!errorMessage}
              required={required}
              rightIcon={<FontAwesome color={theme.colors.text} name="caret-down" size={20} />}
              value={selected ? (selected.inputLabel ?? selected.label) : ''}
            />
          </View>
        )}
      </Pressable>

      <BottomSheetModal
        ref={sheet}
        // The library makes the whole sheet one "Bottom Sheet" element by default, which hides the options from
        // screen readers
        accessible={false}
        android_keyboardInputMode="adjustResize"
        backdropComponent={renderBackdrop}
        // Long lists open at a fixed height, so the sheet doesn't jump while the search narrows them;
        // short ones fit their content, up to the same height
        enableDynamicSizing={!searchable}
        // Rises with the keyboard, so the options stay visible while searching
        keyboardBehavior="interactive"
        keyboardBlurBehavior="restore"
        maxDynamicContentSize={windowHeight * sheetHeight}
        snapPoints={searchable ? [`${sheetHeight * 100}%`] : undefined}
        // Opens over a sheet already showing (a select in the patient filter) instead of replacing it, which
        // closed the filter
        stackBehavior="push"
        topInset={insets.top}
        onChange={(index) => {
          if (index >= 0) {
            // Screen readers start at the heading rather than wherever they were behind the sheet
            if (heading.current) {
              AccessibilityInfo.sendAccessibilityEvent(heading.current, 'focus');
            }
          }
        }}
        onDismiss={() => {
          setIsOpen(false);
          setQuery('');
        }}
      >
        {searchable ? sheetHeader : null}
        <BottomSheetFlatList
          contentContainerStyle={{ paddingBottom: insets.bottom + Spacing.three }}
          data={visibleOptions}
          ItemSeparatorComponent={Separator}
          // Sized to its content, the sheet only counts the list's height: the title goes in the list, or the sheet
          // comes out a title short and its last options and bottom inset fall under the screen edge
          keyboardShouldPersistTaps="handled"
          keyExtractor={(option) => String(option.value)}
          ListEmptyComponent={
            <Text accessibilityLiveRegion="polite" style={styles.empty}>
              {noResults}
            </Text>
          }
          ListHeaderComponent={searchable ? undefined : sheetHeader}
          renderItem={({ item }) => {
            const isSelected = item.value === value;

            return (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                style={({ pressed }) => [styles.option, pressed && styles.optionPressed]}
                onPress={() => select(item)}
              >
                <Text style={[styles.optionLabel, isSelected && styles.optionSelected]}>{item.label}</Text>
                {/* The tick, not just the colour, marks the selected option */}
                {isSelected ? <Icon color={theme.colors.primary} name="check" size={22} type="material" /> : null}
              </Pressable>
            );
          }}
        />
      </BottomSheetModal>
    </>
  );
}

const Separator = () => {
  const styles = useStyles();

  return <View style={styles.separator} />;
};

const useStyles = makeStyles((theme) => ({
  sheet: {
    paddingHorizontal: Spacing.three,
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: Spacing.two,
    marginBottom: Spacing.two,
  },
  titleWrap: {
    flex: 1,
  },
  title: {
    color: theme.colors.text,
    fontSize: 18,
    fontWeight: FontWeight.bold,
  },
  // 44×44 touch targets around the small icons
  iconButton: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    minWidth: 44,
  },
  search: {
    alignItems: 'center',
    backgroundColor: theme.colors.fieldBackground,
    borderColor: theme.colors.fieldBorder,
    borderRadius: FieldRadius,
    borderWidth: 1,
    flexDirection: 'row',
    gap: Spacing.two,
    marginBottom: Spacing.two,
    paddingLeft: Spacing.two,
  },
  searchInput: {
    color: theme.colors.text,
    flex: 1,
    fontSize: 16,
    minHeight: 44,
  },
  searchPlaceholder: {
    fontSize: PlaceholderFontSize,
  },
  option: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: Spacing.two,
    minHeight: 48,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
  },
  optionPressed: {
    backgroundColor: theme.colors.inputBackground,
  },
  optionLabel: {
    color: theme.colors.text,
    flex: 1,
    fontSize: 16,
  },
  optionSelected: {
    color: theme.colors.primary,
  },
  empty: {
    color: theme.colors.grey,
    padding: Spacing.four,
    textAlign: 'center',
  },
  separator: {
    backgroundColor: '#EBEBEB',
    height: 1,
  },
}));
