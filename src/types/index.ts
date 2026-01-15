// Core data types for Portfolio Charge-Off Forecasting Engine

export type DataType = 'Observed' | 'Forecast';

export type MetricName =
  | 'ChargeOffNBVUSD'
  | 'StoreProjectedRevenueUSD'
  | 'CO_Rate'
  | 'CumulativeChargeOffNBVUSD'
  | 'CumulativeStoreProjectedRevenueUSD'
  | 'CumulativeCO_Rate';

export type AppChannel = 'ECommerce' | 'InStore';

// Raw input data from CSV/Excel (matches the input schema)
export interface RawPortfolioData {
  AgreementVintage: string;
  MonthSinceOrigination: number;
  MonthEnding: string;
  AppChannel: AppChannel;
  StoreProjectedRevenueUSD: number | null;
  NewAgreementDeliveryValueUSD: number | null;
  ReturnValueUSD: number | null;
  EarlyPayoutValueUSD: number | null;
  FullPayoutValueUSD: number | null;
  NetChargeOfValueUSD: number | null;
  NetChargeOfNBVUSD: number | null;
  OldMoneyUSD: number | null;
  NewMoneyUSD: number | null;
  EarlyPayoutRevenueUSD: number | null;
  RiskAdjustedMargin: number | null;
  ChargeOffNBVUSD: number | null;
  RecoveryChargeOfNBVUSD: number | null;
  ChargeOfValueUSD: number | null;
  RecoveryChargeOfValueUSD: number | null;
}

// Unified data point for vintage curves
export interface VintageCurveDataPoint {
  AgreementVintage: Date;
  AppChannel: AppChannel;
  MonthSinceOrigination: number;
  MonthEnding: Date;
  Value: number;
  MetricName: MetricName;
  DataType: DataType;
}

// Chart display data point with additional computed fields
export interface ChartDataPoint {
  age: number; // MonthSinceOrigination (0..25)
  vintageKey: string; // "MMM-YYYY_Channel" for unique identification
  value: number;
  dataType: DataType;
  monthEnding: Date;
  agreementVintage: Date;
  appChannel: AppChannel;
  metricName: MetricName;
}

// Aggregated curve for charting
export interface VintageCurve {
  vintageKey: string;
  agreementVintage: Date;
  appChannel: AppChannel;
  color: string;
  dataPoints: ChartDataPoint[];
  visible: boolean;
}

// Template curve for reference overlay
export interface TemplateCurve {
  appChannel: AppChannel;
  dataPoints: { age: number; value: number }[];
}

// Matrix cell for export
export interface MatrixCell {
  value: number | null;
  dataType: DataType | null;
  age: number;
}

// Matrix structure for export
export interface VintageMonthMatrix {
  vintages: Date[]; // Column headers
  monthEndings: Date[]; // Row headers
  cells: Map<string, MatrixCell>; // Key: "vintage_monthEnding"
  appChannel: AppChannel;
  metricName: MetricName;
}

// Export configuration
export interface ExportConfig {
  channels: AppChannel[];
  metrics: MetricName[];
  asOfDate: Date | null;
  includeAllTabs: boolean;
}

// Export metadata
export interface ExportMetadata {
  exportTimestamp: Date;
  filtersUsed: {
    asOfCutoff: Date | null;
    channels: AppChannel[];
    metrics: MetricName[];
  };
  maxAge: number;
  blendWindow: number;
  modelVersion: string;
  templateVersion: string;
}

// Filter state for the UI
export interface FilterState {
  appChannel: AppChannel | 'All';
  metricName: MetricName;
  vintageRange: {
    start: Date | null;
    end: Date | null;
  };
  maxMonthEnding: Date | null;
  excludeSmallDenominators: boolean;
  minDenominator: number;
  highlightLatestN: number | null;
  showTemplate: boolean;
  selectedVintages: Set<string>;
}

// Tooltip data
export interface TooltipData {
  agreementVintage: Date;
  appChannel: AppChannel;
  monthSinceOrigination: number;
  monthEnding: Date;
  value: number;
  metricName: MetricName;
  dataType: DataType;
}

// Constants
export const MAX_AGE = 25;
export const BLEND_WINDOW = 3;
export const MODEL_VERSION = '1.0.0';
export const TEMPLATE_VERSION = '1.0.0';

// Metric display configuration
export const METRIC_CONFIG: Record<MetricName, {
  label: string;
  format: 'currency' | 'percent' | 'decimal';
  decimals: number;
  signed: boolean;
}> = {
  ChargeOffNBVUSD: {
    label: 'Charge-Off NBV (USD)',
    format: 'currency',
    decimals: 2,
    signed: true,
  },
  StoreProjectedRevenueUSD: {
    label: 'Store Projected Revenue (USD)',
    format: 'currency',
    decimals: 2,
    signed: true,
  },
  CO_Rate: {
    label: 'CO Rate (ChargeOff / Revenue)',
    format: 'decimal',
    decimals: 4,
    signed: true,
  },
  CumulativeChargeOffNBVUSD: {
    label: 'Cumulative Charge-Off NBV (USD)',
    format: 'currency',
    decimals: 2,
    signed: true,
  },
  CumulativeStoreProjectedRevenueUSD: {
    label: 'Cumulative Revenue (USD)',
    format: 'currency',
    decimals: 2,
    signed: true,
  },
  CumulativeCO_Rate: {
    label: 'Cumulative CO Rate',
    format: 'decimal',
    decimals: 4,
    signed: true,
  },
};

// Color palette for vintage curves
export const VINTAGE_COLORS = [
  '#3b82f6', // blue
  '#ef4444', // red
  '#22c55e', // green
  '#f59e0b', // amber
  '#8b5cf6', // violet
  '#06b6d4', // cyan
  '#ec4899', // pink
  '#84cc16', // lime
  '#f97316', // orange
  '#6366f1', // indigo
  '#14b8a6', // teal
  '#a855f7', // purple
  '#eab308', // yellow
  '#64748b', // slate
  '#0ea5e9', // sky
  '#d946ef', // fuchsia
];
