import * as XLSX from 'xlsx';
import {
  VintageMonthMatrix,
  ExportConfig,
  ExportMetadata,
  AppChannel,
  MetricName,
  MAX_AGE,
  BLEND_WINDOW,
  MODEL_VERSION,
  TEMPLATE_VERSION,
  METRIC_CONFIG,
} from '../types';
import {
  formatMonthYear,
  createCellKey,
} from '../utils/dateUtils';
import { getExcelNumberFormat } from '../utils/formatUtils';
import { buildVintageMonthMatrix, getProcessedData } from './dataService';

// Excel fill colors
const OBSERVED_FILL = {
  patternType: 'solid',
  fgColor: { rgb: 'D9EAD3' }, // Light green
};

const FORECAST_FILL = {
  patternType: 'solid',
  fgColor: { rgb: 'FFF2CC' }, // Light yellow
};

const HEADER_FILL = {
  patternType: 'solid',
  fgColor: { rgb: 'E2E8F0' }, // Gray
};

/**
 * Create the export workbook with all required tabs
 */
export function exportVintageMonthMatrix(config: ExportConfig): void {
  const workbook = XLSX.utils.book_new();
  const data = getProcessedData();

  // Determine which channels and metrics to export
  const channels = config.channels.length > 0 ? config.channels : ['ECommerce', 'InStore'] as AppChannel[];
  const metrics: MetricName[] = config.includeAllTabs
    ? ['ChargeOffNBVUSD', 'StoreProjectedRevenueUSD', 'CO_Rate']
    : config.metrics;

  // Create tabs for each channel/metric combination
  for (const channel of channels) {
    for (const metric of metrics) {
      const matrix = buildVintageMonthMatrix(data, channel, metric);
      const sheetName = createSheetName(channel, metric);
      const worksheet = createMatrixWorksheet(matrix, metric);
      XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
    }
  }

  // Add Metadata tab
  const metadataSheet = createMetadataWorksheet(config, channels, metrics);
  XLSX.utils.book_append_sheet(workbook, metadataSheet, 'Metadata');

  // Generate filename with timestamp
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const filename = `VintageMonthMatrix_${timestamp}.xlsx`;

  // Write and download
  XLSX.writeFile(workbook, filename);
}

/**
 * Create a sanitized sheet name
 */
function createSheetName(channel: AppChannel, metric: MetricName): string {
  const metricShort: Record<MetricName, string> = {
    ChargeOffNBVUSD: 'CO_NBV',
    StoreProjectedRevenueUSD: 'Revenue',
    CO_Rate: 'CO_Rate',
    CumulativeChargeOffNBVUSD: 'Cum_CO',
    CumulativeStoreProjectedRevenueUSD: 'Cum_Rev',
    CumulativeCO_Rate: 'Cum_Rate',
  };

  const channelShort = channel === 'ECommerce' ? 'ECom' : 'Store';
  const name = `${channelShort}_${metricShort[metric]}`;

  // Excel sheet names max 31 chars
  return name.substring(0, 31);
}

/**
 * Create the matrix worksheet with styling
 */
function createMatrixWorksheet(matrix: VintageMonthMatrix, metric: MetricName): XLSX.WorkSheet {
  const { vintages, monthEndings, cells } = matrix;

  // Build the data array
  const wsData: (string | number | null)[][] = [];

  // Header row: empty cell + vintage dates
  const headerRow: (string | null)[] = ['MonthEnding'];
  for (const vintage of vintages) {
    headerRow.push(formatMonthYear(vintage));
  }
  wsData.push(headerRow);

  // Data rows: monthEnding + values for each vintage
  for (const monthEnding of monthEndings) {
    const row: (string | number | null)[] = [formatMonthYear(monthEnding)];

    for (const vintage of vintages) {
      const cellKey = createCellKey(vintage, monthEnding);
      const cell = cells.get(cellKey);

      if (cell && cell.value !== null) {
        row.push(cell.value);
      } else {
        row.push(null);
      }
    }

    wsData.push(row);
  }

  // Create worksheet
  const worksheet = XLSX.utils.aoa_to_sheet(wsData);

  // Apply styling
  applyWorksheetStyling(worksheet, matrix, metric, vintages.length, monthEndings.length);

  return worksheet;
}

/**
 * Apply conditional formatting and freeze panes
 */
function applyWorksheetStyling(
  worksheet: XLSX.WorkSheet,
  matrix: VintageMonthMatrix,
  metric: MetricName,
  numVintages: number,
  numMonthEndings: number
): void {
  const { vintages, monthEndings, cells } = matrix;
  const numberFormat = getExcelNumberFormat(metric);

  // Set column widths
  const colWidths: XLSX.ColInfo[] = [{ wch: 12 }]; // First column
  for (let i = 0; i < numVintages; i++) {
    colWidths.push({ wch: 14 });
  }
  worksheet['!cols'] = colWidths;

  // Freeze panes: freeze first row and first column
  worksheet['!freeze'] = { xSplit: 1, ySplit: 1, topLeftCell: 'B2', activePane: 'bottomRight' };

  // Apply cell styles
  const range = XLSX.utils.decode_range(worksheet['!ref'] || 'A1');

  for (let R = range.s.r; R <= range.e.r; R++) {
    for (let C = range.s.c; C <= range.e.c; C++) {
      const cellAddress = XLSX.utils.encode_cell({ r: R, c: C });
      const cell = worksheet[cellAddress];

      if (!cell) continue;

      // Initialize cell style if not present
      if (!cell.s) cell.s = {};

      // Header row styling
      if (R === 0) {
        cell.s = {
          ...cell.s,
          fill: HEADER_FILL,
          font: { bold: true },
          alignment: { horizontal: 'center' },
        };
      }
      // First column styling (row headers)
      else if (C === 0) {
        cell.s = {
          ...cell.s,
          fill: HEADER_FILL,
          font: { bold: true },
        };
      }
      // Data cells
      else if (R > 0 && C > 0) {
        const vintageIndex = C - 1;
        const monthEndingIndex = R - 1;

        if (vintageIndex < vintages.length && monthEndingIndex < monthEndings.length) {
          const vintage = vintages[vintageIndex];
          const monthEnding = monthEndings[monthEndingIndex];
          const cellKey = createCellKey(vintage, monthEnding);
          const matrixCell = cells.get(cellKey);

          if (matrixCell && matrixCell.value !== null) {
            // Apply conditional formatting based on data type
            const fill = matrixCell.dataType === 'Observed' ? OBSERVED_FILL : FORECAST_FILL;

            cell.s = {
              ...cell.s,
              fill,
              alignment: { horizontal: 'right' },
            };

            // Apply number format
            cell.z = numberFormat;
          }
        }
      }
    }
  }
}

/**
 * Create the Metadata worksheet
 */
function createMetadataWorksheet(
  config: ExportConfig,
  channels: AppChannel[],
  metrics: MetricName[]
): XLSX.WorkSheet {
  const metadata: (string | number | null)[][] = [
    ['Export Metadata'],
    [],
    ['Export Timestamp', new Date().toISOString()],
    [],
    ['Filters Used'],
    ['As-of Cutoff', config.asOfDate ? config.asOfDate.toISOString() : 'None'],
    ['Channels', channels.join(', ')],
    ['Metrics', metrics.map(m => METRIC_CONFIG[m].label).join(', ')],
    [],
    ['Model Parameters'],
    ['MAX_AGE', MAX_AGE],
    ['BLEND_WINDOW', BLEND_WINDOW],
    [],
    ['Version Information'],
    ['Model Version', MODEL_VERSION],
    ['Template Version', TEMPLATE_VERSION],
    [],
    ['Color Legend'],
    ['Observed Data', 'Light Green (#D9EAD3)'],
    ['Forecast Data', 'Light Yellow (#FFF2CC)'],
    [],
    ['Notes'],
    ['- Rows represent Performance Month (MonthEnding), sorted oldest to newest'],
    ['- Columns represent Agreement Vintage, sorted oldest to newest'],
    ['- Each cell contains the metric value for that vintage at the implied age'],
    ['- Observed cells are from actual/realized data'],
    ['- Forecast cells are from model predictions'],
    ['- Blank cells indicate no data available for that vintage/month combination'],
    ['- Signed values are preserved (negative for charge-offs)'],
  ];

  const worksheet = XLSX.utils.aoa_to_sheet(metadata);

  // Style the metadata sheet
  worksheet['!cols'] = [{ wch: 25 }, { wch: 50 }];

  // Style header
  const titleCell = worksheet['A1'];
  if (titleCell) {
    titleCell.s = {
      font: { bold: true, sz: 14 },
    };
  }

  return worksheet;
}

/**
 * Export a single metric for a specific channel
 */
export function exportSingleMetric(
  channel: AppChannel,
  metric: MetricName,
  asOfDate: Date | null
): void {
  const config: ExportConfig = {
    channels: [channel],
    metrics: [metric],
    asOfDate,
    includeAllTabs: false,
  };

  exportVintageMonthMatrix(config);
}

/**
 * Export all metrics for all channels (full export)
 */
export function exportFullMatrix(asOfDate: Date | null): void {
  const config: ExportConfig = {
    channels: ['ECommerce', 'InStore'],
    metrics: ['ChargeOffNBVUSD', 'StoreProjectedRevenueUSD', 'CO_Rate'],
    asOfDate,
    includeAllTabs: true,
  };

  exportVintageMonthMatrix(config);
}

/**
 * Generate preview data for the matrix (for UI display)
 */
export function getMatrixPreview(
  channel: AppChannel,
  metric: MetricName,
  maxRows: number = 10,
  maxCols: number = 8
): {
  headers: string[];
  rows: { monthEnding: string; values: { value: number | null; dataType: 'Observed' | 'Forecast' | null }[] }[];
} {
  const data = getProcessedData();
  const matrix = buildVintageMonthMatrix(data, channel, metric);

  const limitedVintages = matrix.vintages.slice(-maxCols);
  const limitedMonthEndings = matrix.monthEndings.slice(-maxRows);

  const headers = ['MonthEnding', ...limitedVintages.map(v => formatMonthYear(v))];

  const rows = limitedMonthEndings.map(monthEnding => {
    const values = limitedVintages.map(vintage => {
      const cellKey = createCellKey(vintage, monthEnding);
      const cell = matrix.cells.get(cellKey);
      return cell ? { value: cell.value, dataType: cell.dataType } : { value: null, dataType: null };
    });

    return {
      monthEnding: formatMonthYear(monthEnding),
      values,
    };
  });

  return { headers, rows };
}
