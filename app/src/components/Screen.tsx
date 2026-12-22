import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme, type Theme } from '../theme';
import { IconButton } from './IconButton';

interface Props {
  title: string;
  /** A quiet line under the title, e.g. the date. */
  subtitle?: string;
  /** Show a back arrow (screens opened on top of the tabs). */
  back?: boolean;
  /** On a tab, the tab bar already covers the bottom of the phone. */
  tab?: boolean;
  /** If given, pulling down runs it. */
  onRefresh?: () => void;
  refreshing?: boolean;
  children: ReactNode;
}

/** The frame every screen shares: title, scrolling content, room for the system bars. */
export function Screen({ title, subtitle, back, tab, onRefresh, refreshing = false, children }: Props) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: insets.top + (back ? theme.spacing.sm : theme.spacing.xl),
          paddingBottom: (tab ? 0 : insets.bottom) + theme.spacing.xxl,
        },
      ]}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        onRefresh ? (
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[theme.colors.primary]}
            progressBackgroundColor={theme.colors.surface}
          />
        ) : undefined
      }
    >
      <View>
        {back ? (
          <View style={styles.back}>
            <IconButton icon="arrow-back" label="Back" onPress={() => router.back()} />
          </View>
        ) : null}
        <Text style={styles.headline} accessibilityRole="header">
          {title}
        </Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      {children}
    </ScrollView>
  );
}

function makeStyles({ colors, typography, spacing }: Theme) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    content: { paddingHorizontal: spacing.xl, gap: spacing.xl, flexGrow: 1 },
    back: { marginLeft: -spacing.md, alignSelf: 'flex-start' }, // lines the arrow up with the text
    headline: { ...typography.headline, color: colors.onBackground },
    subtitle: { ...typography.bodySmall, color: colors.onSurfaceMuted },
  });
}
