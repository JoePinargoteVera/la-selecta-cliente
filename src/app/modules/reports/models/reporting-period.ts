import { ReportFilters } from './reporting.models';

export type PeriodPreset = 'today' | 'yesterday' | 'week' | 'previous_week' | 'month' | 'previous_month' | 'quarter' | 'previous_quarter' | 'year' | 'previous_year';

export const PERIOD_PRESETS: ReadonlyArray<{ value: PeriodPreset; label: string }> = [
  { value: 'today', label: 'Hoy' },
  { value: 'yesterday', label: 'Ayer' },
  { value: 'week', label: 'Esta semana' },
  { value: 'previous_week', label: 'Semana anterior' },
  { value: 'month', label: 'Este mes' },
  { value: 'previous_month', label: 'Mes anterior' },
  { value: 'quarter', label: 'Trimestre' },
  { value: 'previous_quarter', label: 'Trimestre anterior' },
  { value: 'year', label: 'Año' },
  { value: 'previous_year', label: 'Año anterior' },
];

export function filtersForPreset(filters: ReportFilters, preset: PeriodPreset): ReportFilters {
  const today = startOfDay(new Date());
  let from = new Date(today);
  let to = new Date(today);

  if (preset === 'yesterday') {
    from.setDate(from.getDate() - 1);
    to = new Date(from);
  } else if (preset === 'week') {
    const mondayOffset = (today.getDay() + 6) % 7;
    from.setDate(today.getDate() - mondayOffset);
  } else if (preset === 'previous_week') {
    const mondayOffset = (today.getDay() + 6) % 7;
    to.setDate(today.getDate() - mondayOffset - 1);
    from = new Date(to); from.setDate(to.getDate() - 6);
  } else if (preset === 'month') {
    from = new Date(today.getFullYear(), today.getMonth(), 1);
  } else if (preset === 'previous_month') {
    from = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    to = new Date(today.getFullYear(), today.getMonth(), 0);
  } else if (preset === 'quarter') {
    from = new Date(today.getFullYear(), Math.floor(today.getMonth() / 3) * 3, 1);
  } else if (preset === 'previous_quarter') {
    const currentQuarter = Math.floor(today.getMonth() / 3) * 3;
    from = new Date(today.getFullYear(), currentQuarter - 3, 1);
    to = new Date(today.getFullYear(), currentQuarter, 0);
  } else if (preset === 'year') {
    from = new Date(today.getFullYear(), 0, 1);
  } else if (preset === 'previous_year') {
    from = new Date(today.getFullYear() - 1, 0, 1);
    to = new Date(today.getFullYear() - 1, 11, 31);
  }

  const comparison = preset.startsWith('previous_') ? preset.replace('previous_', '') : 'previous';
  return { ...filters, from: localDate(from), to: localDate(to), comparison: comparison as ReportFilters['comparison'] };
}

export function localDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}
