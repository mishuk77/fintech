import {
  RawPortfolioData,
  VintageCurveDataPoint,
  ChartDataPoint,
  VintageCurve,
  VintageMonthMatrix,
  MatrixCell,
  AppChannel,
  MetricName,
  DataType,
  FilterState,
  TemplateCurve,
  MAX_AGE,
  VINTAGE_COLORS,
} from '../types';
import {
  parseDate,
  formatMonthYear,
  createVintageKey,
  createCellKey,
  calculateMonthEnding,
  calculateAge,
  getUniqueSortedDates,
} from '../utils/dateUtils';

// Store for loaded data
let rawData: RawPortfolioData[] = [];
let processedData: VintageCurveDataPoint[] = [];

/**
 * Load raw data from file input (CSV/Excel parsing would happen here)
 */
export function loadRawData(data: RawPortfolioData[]): void {
  rawData = data;
  processedData = processRawData(data);
}

/**
 * Get the current raw data
 */
export function getRawData(): RawPortfolioData[] {
  return rawData;
}

/**
 * Process raw data into unified VintageCurveDataPoint format
 */
function processRawData(data: RawPortfolioData[]): VintageCurveDataPoint[] {
  const result: VintageCurveDataPoint[] = [];

  for (const row of data) {
    const agreementVintage = parseDate(row.AgreementVintage);
    const monthEnding = parseDate(row.MonthEnding);

    // ChargeOffNBVUSD (signed negative)
    if (row.ChargeOffNBVUSD !== null) {
      result.push({
        AgreementVintage: agreementVintage,
        AppChannel: row.AppChannel,
        MonthSinceOrigination: row.MonthSinceOrigination,
        MonthEnding: monthEnding,
        Value: row.ChargeOffNBVUSD,
        MetricName: 'ChargeOffNBVUSD',
        DataType: 'Observed',
      });
    }

    // StoreProjectedRevenueUSD (signed positive)
    if (row.StoreProjectedRevenueUSD !== null) {
      result.push({
        AgreementVintage: agreementVintage,
        AppChannel: row.AppChannel,
        MonthSinceOrigination: row.MonthSinceOrigination,
        MonthEnding: monthEnding,
        Value: row.StoreProjectedRevenueUSD,
        MetricName: 'StoreProjectedRevenueUSD',
        DataType: 'Observed',
      });
    }

    // CO Rate = ChargeOffNBVUSD / StoreProjectedRevenueUSD (signed negative)
    if (
      row.ChargeOffNBVUSD !== null &&
      row.StoreProjectedRevenueUSD !== null &&
      row.StoreProjectedRevenueUSD !== 0
    ) {
      result.push({
        AgreementVintage: agreementVintage,
        AppChannel: row.AppChannel,
        MonthSinceOrigination: row.MonthSinceOrigination,
        MonthEnding: monthEnding,
        Value: row.ChargeOffNBVUSD / row.StoreProjectedRevenueUSD,
        MetricName: 'CO_Rate',
        DataType: 'Observed',
      });
    }
  }

  return result;
}

/**
 * Add forecast data points
 */
export function addForecastData(forecastPoints: VintageCurveDataPoint[]): void {
  processedData = [...processedData, ...forecastPoints];
}

/**
 * Get all processed data points
 */
export function getProcessedData(): VintageCurveDataPoint[] {
  return processedData;
}

/**
 * Get unique vintages from the data
 */
export function getUniqueVintages(): Date[] {
  const vintages = processedData.map(d => d.AgreementVintage);
  return getUniqueSortedDates(vintages);
}

/**
 * Get unique channels from the data
 */
export function getUniqueChannels(): AppChannel[] {
  const channels = new Set<AppChannel>();
  processedData.forEach(d => channels.add(d.AppChannel));
  return Array.from(channels).sort();
}

/**
 * Filter data based on filter state
 */
export function filterData(
  data: VintageCurveDataPoint[],
  filters: FilterState
): VintageCurveDataPoint[] {
  return data.filter(point => {
    // Filter by channel
    if (filters.appChannel !== 'All' && point.AppChannel !== filters.appChannel) {
      return false;
    }

    // Filter by metric
    if (point.MetricName !== filters.metricName) {
      return false;
    }

    // Filter by vintage range
    if (filters.vintageRange.start && point.AgreementVintage < filters.vintageRange.start) {
      return false;
    }
    if (filters.vintageRange.end && point.AgreementVintage > filters.vintageRange.end) {
      return false;
    }

    // Filter by max month ending
    if (filters.maxMonthEnding && point.MonthEnding > filters.maxMonthEnding) {
      return false;
    }

    // Filter by selected vintages
    const vintageKey = createVintageKey(point.AgreementVintage, point.AppChannel);
    if (filters.selectedVintages.size > 0 && !filters.selectedVintages.has(vintageKey)) {
      return false;
    }

    return true;
  });
}

/**
 * Transform filtered data into vintage curves for charting
 */
export function buildVintageCurves(
  data: VintageCurveDataPoint[],
  metricName: MetricName
): VintageCurve[] {
  const curveMap = new Map<string, VintageCurve>();
  let colorIndex = 0;

  const filteredData = data.filter(d => d.MetricName === metricName);

  for (const point of filteredData) {
    const vintageKey = createVintageKey(point.AgreementVintage, point.AppChannel);

    if (!curveMap.has(vintageKey)) {
      curveMap.set(vintageKey, {
        vintageKey,
        agreementVintage: point.AgreementVintage,
        appChannel: point.AppChannel,
        color: VINTAGE_COLORS[colorIndex % VINTAGE_COLORS.length],
        dataPoints: [],
        visible: true,
      });
      colorIndex++;
    }

    const curve = curveMap.get(vintageKey)!;
    curve.dataPoints.push({
      age: point.MonthSinceOrigination,
      vintageKey,
      value: point.Value,
      dataType: point.DataType,
      monthEnding: point.MonthEnding,
      agreementVintage: point.AgreementVintage,
      appChannel: point.AppChannel,
      metricName: point.MetricName,
    });
  }

  // Sort data points by age within each curve
  for (const curve of curveMap.values()) {
    curve.dataPoints.sort((a, b) => a.age - b.age);
  }

  // Sort curves by vintage date
  return Array.from(curveMap.values()).sort(
    (a, b) => a.agreementVintage.getTime() - b.agreementVintage.getTime()
  );
}

/**
 * Build the Vintage × Month matrix for export
 */
export function buildVintageMonthMatrix(
  data: VintageCurveDataPoint[],
  channel: AppChannel,
  metricName: MetricName
): VintageMonthMatrix {
  const filteredData = data.filter(
    d => d.AppChannel === channel && d.MetricName === metricName
  );

  const vintagesSet = new Set<number>();
  const monthEndingsSet = new Set<number>();
  const cellMap = new Map<string, MatrixCell>();

  for (const point of filteredData) {
    vintagesSet.add(point.AgreementVintage.getTime());
    monthEndingsSet.add(point.MonthEnding.getTime());

    const cellKey = createCellKey(point.AgreementVintage, point.MonthEnding);
    const existingCell = cellMap.get(cellKey);

    // If both observed and forecast exist, prefer observed
    if (!existingCell || (existingCell.dataType === 'Forecast' && point.DataType === 'Observed')) {
      cellMap.set(cellKey, {
        value: point.Value,
        dataType: point.DataType,
        age: point.MonthSinceOrigination,
      });
    }
  }

  // Convert to sorted arrays
  const vintages = Array.from(vintagesSet)
    .map(t => new Date(t))
    .sort((a, b) => a.getTime() - b.getTime());

  const monthEndings = Array.from(monthEndingsSet)
    .map(t => new Date(t))
    .sort((a, b) => a.getTime() - b.getTime());

  return {
    vintages,
    monthEndings,
    cells: cellMap,
    appChannel: channel,
    metricName,
  };
}

/**
 * Generate template curve for a given channel (average/baseline curve)
 */
export function generateTemplateCurve(
  data: VintageCurveDataPoint[],
  channel: AppChannel,
  metricName: MetricName
): TemplateCurve {
  const filteredData = data.filter(
    d => d.AppChannel === channel && d.MetricName === metricName && d.DataType === 'Observed'
  );

  // Group by age and calculate average
  const ageMap = new Map<number, number[]>();

  for (const point of filteredData) {
    if (!ageMap.has(point.MonthSinceOrigination)) {
      ageMap.set(point.MonthSinceOrigination, []);
    }
    ageMap.get(point.MonthSinceOrigination)!.push(point.Value);
  }

  const dataPoints: { age: number; value: number }[] = [];

  for (let age = 0; age <= MAX_AGE; age++) {
    const values = ageMap.get(age);
    if (values && values.length > 0) {
      const avg = values.reduce((sum, v) => sum + v, 0) / values.length;
      dataPoints.push({ age, value: avg });
    }
  }

  return {
    appChannel: channel,
    dataPoints,
  };
}

/**
 * Generate sample data for demonstration
 */
export function generateSampleData(): RawPortfolioData[] {
  const channels: AppChannel[] = ['ECommerce', 'InStore'];
  const sampleData: RawPortfolioData[] = [];

  // Generate vintages from August 2025 to December 2025
  const vintages = [
    '8/31/2025 0:00',
    '9/30/2025 0:00',
    '10/31/2025 0:00',
    '11/30/2025 0:00',
    '12/31/2025 0:00',
  ];

  for (const vintage of vintages) {
    const vintageDate = parseDate(vintage.split(' ')[0]);

    for (const channel of channels) {
      // Generate data for ages 0-4 (older vintages have more months of data)
      const vintageIndex = vintages.indexOf(vintage);
      const maxAge = 4 - vintageIndex; // Older vintages have more observed data

      for (let age = 0; age <= maxAge; age++) {
        const monthEnding = calculateMonthEnding(vintageDate, age);

        // Generate realistic-looking values
        const baseRevenue = channel === 'ECommerce' ? 5000000 : 3500000;
        const revenueVariation = Math.random() * 1000000 - 500000;
        const revenue = baseRevenue + revenueVariation;

        // Charge-offs increase with age, negative values
        const baseChargeOff = -20000 - age * 15000;
        const chargeOffVariation = Math.random() * 10000 - 5000;
        const chargeOff = baseChargeOff + chargeOffVariation;

        sampleData.push({
          AgreementVintage: vintage,
          MonthSinceOrigination: age,
          MonthEnding: `${monthEnding.getMonth() + 1}/${monthEnding.getDate()}/${monthEnding.getFullYear()} 0:00`,
          AppChannel: channel,
          StoreProjectedRevenueUSD: revenue,
          NewAgreementDeliveryValueUSD: null,
          ReturnValueUSD: null,
          EarlyPayoutValueUSD: null,
          FullPayoutValueUSD: null,
          NetChargeOfValueUSD: null,
          NetChargeOfNBVUSD: null,
          OldMoneyUSD: null,
          NewMoneyUSD: null,
          EarlyPayoutRevenueUSD: null,
          RiskAdjustedMargin: null,
          ChargeOffNBVUSD: chargeOff,
          RecoveryChargeOfNBVUSD: null,
          ChargeOfValueUSD: null,
          RecoveryChargeOfValueUSD: null,
        });
      }
    }
  }

  return sampleData;
}

/**
 * Generate forecast data points for vintages that don't have complete data
 */
export function generateForecastData(
  observedData: VintageCurveDataPoint[],
  template: TemplateCurve,
  metricName: MetricName
): VintageCurveDataPoint[] {
  const forecastPoints: VintageCurveDataPoint[] = [];

  // Group observed data by vintage + channel
  const vintageMap = new Map<string, { vintage: Date; channel: AppChannel; maxObservedAge: number }>();

  for (const point of observedData) {
    if (point.AppChannel !== template.appChannel || point.MetricName !== metricName) {
      continue;
    }

    const key = createVintageKey(point.AgreementVintage, point.AppChannel);

    if (!vintageMap.has(key)) {
      vintageMap.set(key, {
        vintage: point.AgreementVintage,
        channel: point.AppChannel,
        maxObservedAge: point.MonthSinceOrigination,
      });
    } else {
      const existing = vintageMap.get(key)!;
      if (point.MonthSinceOrigination > existing.maxObservedAge) {
        existing.maxObservedAge = point.MonthSinceOrigination;
      }
    }
  }

  // Generate forecasts for ages beyond observed
  for (const { vintage, channel, maxObservedAge } of vintageMap.values()) {
    // Get the last observed value to anchor the forecast
    const lastObserved = observedData.find(
      p =>
        p.AgreementVintage.getTime() === vintage.getTime() &&
        p.AppChannel === channel &&
        p.MetricName === metricName &&
        p.MonthSinceOrigination === maxObservedAge
    );

    if (!lastObserved) continue;

    // Get template value at last observed age
    const templateAtLastAge = template.dataPoints.find(t => t.age === maxObservedAge);

    // Calculate scaling factor from observed to template
    const scaleFactor = templateAtLastAge
      ? lastObserved.Value / templateAtLastAge.value
      : 1;

    // Generate forecast points for ages beyond observed
    for (let age = maxObservedAge + 1; age <= MAX_AGE; age++) {
      const templatePoint = template.dataPoints.find(t => t.age === age);

      if (templatePoint) {
        const monthEnding = calculateMonthEnding(vintage, age);

        forecastPoints.push({
          AgreementVintage: vintage,
          AppChannel: channel,
          MonthSinceOrigination: age,
          MonthEnding: monthEnding,
          Value: templatePoint.value * scaleFactor,
          MetricName: metricName,
          DataType: 'Forecast',
        });
      }
    }
  }

  return forecastPoints;
}

/**
 * Compute cumulative metrics from base metrics
 */
export function computeCumulativeMetrics(
  data: VintageCurveDataPoint[]
): VintageCurveDataPoint[] {
  const cumulativePoints: VintageCurveDataPoint[] = [];

  // Group by vintage + channel
  const groups = new Map<string, VintageCurveDataPoint[]>();

  for (const point of data) {
    const key = createVintageKey(point.AgreementVintage, point.AppChannel);
    if (!groups.has(key)) {
      groups.set(key, []);
    }
    groups.get(key)!.push(point);
  }

  for (const points of groups.values()) {
    // Sort by age
    const sorted = [...points].sort((a, b) => a.MonthSinceOrigination - b.MonthSinceOrigination);

    let cumulativeCO = 0;
    let cumulativeRevenue = 0;

    for (const point of sorted) {
      if (point.MetricName === 'ChargeOffNBVUSD') {
        cumulativeCO += point.Value;
        cumulativePoints.push({
          ...point,
          Value: cumulativeCO,
          MetricName: 'CumulativeChargeOffNBVUSD',
        });
      } else if (point.MetricName === 'StoreProjectedRevenueUSD') {
        cumulativeRevenue += point.Value;
        cumulativePoints.push({
          ...point,
          Value: cumulativeRevenue,
          MetricName: 'CumulativeStoreProjectedRevenueUSD',
        });

        // Also compute cumulative rate if we have both
        const coPointAtAge = sorted.find(
          p =>
            p.MetricName === 'ChargeOffNBVUSD' &&
            p.MonthSinceOrigination === point.MonthSinceOrigination
        );

        if (coPointAtAge && cumulativeRevenue !== 0) {
          const rateDataType = point.DataType === 'Forecast' || coPointAtAge.DataType === 'Forecast'
            ? 'Forecast'
            : 'Observed';

          cumulativePoints.push({
            AgreementVintage: point.AgreementVintage,
            AppChannel: point.AppChannel,
            MonthSinceOrigination: point.MonthSinceOrigination,
            MonthEnding: point.MonthEnding,
            Value: cumulativeCO / cumulativeRevenue,
            MetricName: 'CumulativeCO_Rate',
            DataType: rateDataType,
          });
        }
      }
    }
  }

  return cumulativePoints;
}
