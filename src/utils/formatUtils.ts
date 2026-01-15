import { MetricName, METRIC_CONFIG } from '../types';

/**
 * Format a number as currency (USD)
 */
export function formatCurrency(value: number | null, decimals = 2): string {
  if (value === null || value === undefined || isNaN(value)) return '-';

  const formatter = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

  return formatter.format(value);
}

/**
 * Format a number as percentage
 */
export function formatPercent(value: number | null, decimals = 2): string {
  if (value === null || value === undefined || isNaN(value)) return '-';

  const formatter = new Intl.NumberFormat('en-US', {
    style: 'percent',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

  return formatter.format(value);
}

/**
 * Format a number as decimal
 */
export function formatDecimal(value: number | null, decimals = 4): string {
  if (value === null || value === undefined || isNaN(value)) return '-';

  const formatter = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

  return formatter.format(value);
}

/**
 * Format a value based on the metric configuration
 */
export function formatMetricValue(value: number | null, metricName: MetricName): string {
  const config = METRIC_CONFIG[metricName];

  switch (config.format) {
    case 'currency':
      return formatCurrency(value, config.decimals);
    case 'percent':
      return formatPercent(value, config.decimals);
    case 'decimal':
      return formatDecimal(value, config.decimals);
    default:
      return String(value ?? '-');
  }
}

/**
 * Format a number for Excel (raw number, not formatted string)
 */
export function getExcelNumberFormat(metricName: MetricName): string {
  const config = METRIC_CONFIG[metricName];

  switch (config.format) {
    case 'currency':
      return config.decimals === 0
        ? '$#,##0'
        : `$#,##0.${'0'.repeat(config.decimals)}`;
    case 'percent':
      return config.decimals === 0
        ? '0%'
        : `0.${'0'.repeat(config.decimals)}%`;
    case 'decimal':
      return config.decimals === 0
        ? '0'
        : `0.${'0'.repeat(config.decimals)}`;
    default:
      return 'General';
  }
}

/**
 * Abbreviate large numbers (e.g., 1.5M, 2.3K)
 */
export function abbreviateNumber(value: number): string {
  const absValue = Math.abs(value);
  const sign = value < 0 ? '-' : '';

  if (absValue >= 1_000_000_000) {
    return `${sign}${(absValue / 1_000_000_000).toFixed(1)}B`;
  }
  if (absValue >= 1_000_000) {
    return `${sign}${(absValue / 1_000_000).toFixed(1)}M`;
  }
  if (absValue >= 1_000) {
    return `${sign}${(absValue / 1_000).toFixed(1)}K`;
  }
  return `${sign}${absValue.toFixed(0)}`;
}
