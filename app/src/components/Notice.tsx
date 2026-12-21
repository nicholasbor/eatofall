import { StyleSheet, Text, View } from 'react-native';

import { useTheme, type Theme } from '../theme';
import { SecondaryButton } from './SecondaryButton';

interface Props {
  text: string;
  /** 'error' is for real failures (no connection), never for a blocked goal (DESIGN.md). */
  kind?: 'info' | 'error';
  actionLabel?: string;
  onAction?: () => void;
}

/** A short message with an optional button. Screen readers read it out when it appears. */
export function Notice({ text, kind = 'info', actionLabel, onAction }: Props) {
  const styles = makeStyles(useTheme());
  return (
    <View style={styles.notice} accessibilityLiveRegion="polite">
      <Text style={[styles.text, kind === 'error' && styles.error]}>{text}</Text>
      {actionLabel && onAction ? <SecondaryButton label={actionLabel} onPress={onAction} /> : null}
    </View>
  );
}

function makeStyles({ colors, typography, spacing }: Theme) {
  return StyleSheet.create({
    notice: { gap: spacing.md },
    text: { ...typography.body, color: colors.onBackground },
    error: { color: colors.error },
  });
}
