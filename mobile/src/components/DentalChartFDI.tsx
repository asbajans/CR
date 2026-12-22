import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { hapticLight } from '@/utils/format';
import { colors, radius, spacing, typography } from '@/theme/tokens';
import { ToothFinding } from '@/types';

export const UPPER_TEETH = ['18', '17', '16', '15', '14', '13', '12', '11', '21', '22', '23', '24', '25', '26', '27', '28'];
export const LOWER_TEETH = ['48', '47', '46', '45', '44', '43', '42', '41', '31', '32', '33', '34', '35', '36', '37', '38'];

export const CONDITION_COLORS: Record<string, string> = {
  healthy: 'transparent',
  caries: '#F87171',
  filled: '#7C9BFF',
  root_canal: '#A78BFA',
  crown: '#EAB308',
  implant: '#34D399',
  missing: '#334155',
  extraction: '#FB923C',
  fracture: '#F472B6',
};

function ToothIcon({
  condition,
  selected,
}: {
  condition?: string;
  selected: boolean;
}) {
  const fill = condition ? CONDITION_COLORS[condition] || 'transparent' : 'transparent';
  const stroke = selected ? colors.accent : condition && condition !== 'healthy' ? fill : '#475569';
  const isMissing = condition === 'missing';

  return (
    <Svg width={30} height={30} viewBox="0 0 36 36">
      <Circle cx={18} cy={18} r={15} stroke={stroke} strokeWidth={selected ? 2.4 : 1.5} fill={fill} fillOpacity={condition === 'healthy' || !condition ? 0 : 0.85} />
      <Circle cx={18} cy={18} r={7.5} stroke={selected ? '#fff' : stroke} strokeWidth={1.2} fill="none" opacity={isMissing ? 0.35 : 0.9} />
      <Line x1={7} y1={7} x2={12.5} y2={12.5} stroke={selected ? '#fff' : stroke} strokeWidth={1.1} opacity={0.8} />
      <Line x1={29} y1={7} x2={23.5} y2={12.5} stroke={selected ? '#fff' : stroke} strokeWidth={1.1} opacity={0.8} />
      <Line x1={7} y1={29} x2={12.5} y2={23.5} stroke={selected ? '#fff' : stroke} strokeWidth={1.1} opacity={0.8} />
      <Line x1={29} y1={29} x2={23.5} y2={23.5} stroke={selected ? '#fff' : stroke} strokeWidth={1.1} opacity={0.8} />
      {isMissing ? <Path d="M8 28 L28 8" stroke="#94A3B8" strokeWidth={2.2} /> : null}
    </Svg>
  );
}

export function DentalChartFDI({
  findings,
  selectedTooth,
  onSelectTooth,
}: {
  findings: ToothFinding[];
  selectedTooth: string;
  onSelectTooth: (toothNo: string) => void;
}) {
  const { t } = useTranslation();
  const byTooth = new Map<string, ToothFinding>();
  for (const f of findings) {
    byTooth.set(String(f.toothNo), f);
  }

  const renderRow = (teeth: string[], numPosition: 'top' | 'bottom') => (
    <View style={styles.row}>
      {teeth.map((toothNo, idx) => {
        const finding = byTooth.get(toothNo);
        const selected = selectedTooth === toothNo;
        return (
          <React.Fragment key={toothNo}>
            {idx === 8 ? <View style={styles.midline} /> : null}
            <TouchableOpacity
              activeOpacity={0.75}
              onPress={() => {
                hapticLight();
                onSelectTooth(toothNo);
              }}
              style={[styles.toothCell, selected && styles.toothCellSelected]}
            >
              {numPosition === 'top' ? (
                <Text style={[styles.toothNum, selected && styles.toothNumSelected]}>{toothNo}</Text>
              ) : null}
              <ToothIcon condition={finding?.condition} selected={selected} />
              {numPosition === 'bottom' ? (
                <Text style={[styles.toothNum, selected && styles.toothNumSelected]}>{toothNo}</Text>
              ) : null}
            </TouchableOpacity>
          </React.Fragment>
        );
      })}
    </View>
  );

  return (
    <View style={styles.wrap}>
      <Text style={typography.label}>{t('clinical.dentalChart')}</Text>
      <View style={styles.chartBox}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.scroll}>
          <View style={{ gap: 14 }}>
            {renderRow(UPPER_TEETH, 'top')}
            <View style={styles.jawDivider} />
            {renderRow(LOWER_TEETH, 'bottom')}
          </View>
        </ScrollView>
        <View style={styles.legendRow}>
          <Text style={styles.sideText}>{t('clinical.patientRight')}</Text>
          <Text style={styles.sideText}>{t('clinical.patientLeft')}</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: spacing.sm,
  },
  chartBox: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
  },
  scroll: {
    paddingHorizontal: spacing.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  midline: {
    width: 1,
    height: 44,
    backgroundColor: colors.borderStrong,
    marginHorizontal: 6,
  },
  jawDivider: {
    height: 1,
    backgroundColor: colors.border,
    marginHorizontal: 4,
  },
  toothCell: {
    width: 38,
    alignItems: 'center',
    paddingVertical: 5,
    borderRadius: radius.sm,
    gap: 3,
  },
  toothCellSelected: {
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: colors.accent,
  },
  toothNum: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  toothNumSelected: {
    color: '#fff',
    fontWeight: '800',
  },
  legendRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: spacing.md,
    paddingHorizontal: spacing.xs,
  },
  sideText: {
    fontSize: 11,
    color: colors.textMuted,
  },
});
