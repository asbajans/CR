import React from 'react';
import { Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Calendar, MessageSquare, UserPlus, Users, CreditCard } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { colors, radius } from '@/theme/tokens';

export type TabBadges = {
  inbox?: number;
  today?: number;
  payments?: number;
};

type TabRoute = {
  key: string;
  name: string;
  params?: object;
};

type TabBarInputProps = {
  state: {
    index: number;
    routes: TabRoute[];
  };
  descriptors: Record<string, { options: { tabBarAccessibilityLabel?: string } }>;
  emitter: {
    emit: (event: { type: 'tabPress'; target: string; canPreventDefault: true }) => { defaultPrevented: boolean };
  };
  navigateToTab: (routeKey: string) => void;
  visibleRoutes: string[];
  badges?: TabBadges;
};

export function FloatingTabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
  visibleRoutes,
  badges,
}: TabBarInputProps) {
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();

  const renderIcon = (name: string, focused: boolean) => {
    const iconColor = focused ? colors.accent : colors.textSecondary;
    const size = 21;
    if (name === 'today') return <Calendar size={size} color={iconColor} strokeWidth={focused ? 2.4 : 1.9} />;
    if (name === 'inbox') return <MessageSquare size={size} color={iconColor} strokeWidth={focused ? 2.4 : 1.9} />;
    if (name === 'leads') return <UserPlus size={size} color={iconColor} strokeWidth={focused ? 2.4 : 1.9} />;
    if (name === 'patients') return <Users size={size} color={iconColor} strokeWidth={focused ? 2.4 : 1.9} />;
    if (name === 'payments') return <CreditCard size={size} color={iconColor} strokeWidth={focused ? 2.4 : 1.9} />;
    return <Calendar size={size} color={iconColor} />;
  };

  const getLabel = (name: string) => {
    if (name === 'today') return t('tabs.today');
    if (name === 'inbox') return t('tabs.inbox');
    if (name === 'leads') return t('tabs.leads');
    if (name === 'patients') return t('tabs.patients');
    if (name === 'payments') return t('tabs.payments');
    return name;
  };

  const filtered = state.routes.filter((route) => visibleRoutes.includes(route.name));

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.wrapper,
        {
          bottom: Math.max(insets.bottom, Platform.OS === 'ios' ? 14 : 12),
        },
      ]}
    >
      <View style={styles.pill}>
        {filtered.map((route) => {
          const index = state.routes.findIndex((r) => r.key === route.key);
          const isFocused = state.index === index;
          const badgeValue =
            route.name === 'inbox'
              ? badges?.inbox
              : route.name === 'payments'
                ? badges?.payments
                : undefined;

          const onPress = () => {
            const event = emitter.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (!isFocused && !event.defaultPrevented) {
              navigateToTab(route.key);
            }
          };

          const { options } = descriptors[route.key];

          return (
            <TouchableOpacity
              key={route.key}
              accessibilityRole="button"
              accessibilityState={isFocused ? { selected: true } : {}}
              accessibilityLabel={options.tabBarAccessibilityLabel}
              activeOpacity={0.78}
              onPress={onPress}
              style={[styles.tabItem, isFocused && styles.tabItemActive]}
            >
              <View style={styles.iconWrap}>
                {renderIcon(route.name, isFocused)}
                {badgeValue && badgeValue > 0 ? (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{badgeValue > 99 ? '99+' : badgeValue}</Text>
                  </View>
                ) : null}
              </View>
              <Text numberOfLines={1} style={[styles.label, isFocused && styles.labelActive]}>
                {getLabel(route.name)}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 16,
    right: 16,
    alignItems: 'center',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    width: '100%',
    maxWidth: 460,
    backgroundColor: 'rgba(19, 28, 46, 0.96)',
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    paddingHorizontal: 8,
    paddingVertical: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.45,
    shadowRadius: 18,
    elevation: 12,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 7,
    paddingHorizontal: 6,
    borderRadius: radius.pill,
    gap: 3,
  },
  tabItemActive: {
    backgroundColor: colors.accentSoft,
  },
  iconWrap: {
    position: 'relative',
  },
  badge: {
    position: 'absolute',
    top: -6,
    right: -10,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: colors.card,
  },
  badgeText: {
    color: '#fff',
    fontSize: 9,
    fontWeight: '800',
  },
  label: {
    fontSize: 10,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  labelActive: {
    color: colors.accent,
  },
});
