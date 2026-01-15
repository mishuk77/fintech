import { useState, useCallback } from 'react';
import { Upload, FileSpreadsheet, Check, AlertCircle, RefreshCw } from 'lucide-react';
import * as XLSX from 'xlsx';
import { RawPortfolioData, AppChannel } from '../types';
import {
  loadRawData,
  generateSampleData,
  getRawData,
  getProcessedData,
  generateForecastData,
  addForecastData,
  generateTemplateCurve,
  computeCumulativeMetrics,
} from '../services/dataService';
import { parseDate, formatMonthYear } from '../utils/dateUtils';

interface UploadStatus {
  type: 'idle' | 'loading' | 'success' | 'error';
  message: string;
  rowCount?: number;
}

export default function DataUploadPage() {
  const [uploadStatus, setUploadStatus] = useState<UploadStatus>({
    type: 'idle',
    message: '',
  });
  const [dataStats, setDataStats] = useState<{
    totalRows: number;
    channels: string[];
    vintageRange: string;
    observedPoints: number;
    forecastPoints: number;
  } | null>(null);

  const updateDataStats = () => {
    const raw = getRawData();
    const processed = getProcessedData();

    if (raw.length === 0) {
      setDataStats(null);
      return;
    }

    const channels = [...new Set(raw.map(r => r.AppChannel))];
    const vintages = raw.map(r => parseDate(r.AgreementVintage.split(' ')[0]));
    const minVintage = new Date(Math.min(...vintages.map(v => v.getTime())));
    const maxVintage = new Date(Math.max(...vintages.map(v => v.getTime())));

    const observedPoints = processed.filter(p => p.DataType === 'Observed').length;
    const forecastPoints = processed.filter(p => p.DataType === 'Forecast').length;

    setDataStats({
      totalRows: raw.length,
      channels,
      vintageRange: `${formatMonthYear(minVintage)} - ${formatMonthYear(maxVintage)}`,
      observedPoints,
      forecastPoints,
    });
  };

  const processUploadedData = useCallback((data: RawPortfolioData[]) => {
    // Load raw data
    loadRawData(data);

    // Generate forecast data
    const observedData = getProcessedData();
    const channels: AppChannel[] = ['ECommerce', 'InStore'];
    const metrics: ('ChargeOffNBVUSD' | 'StoreProjectedRevenueUSD')[] = [
      'ChargeOffNBVUSD',
      'StoreProjectedRevenueUSD',
    ];

    for (const channel of channels) {
      for (const metric of metrics) {
        const template = generateTemplateCurve(observedData, channel, metric);
        if (template.dataPoints.length > 0) {
          const forecasts = generateForecastData(observedData, template, metric);
          addForecastData(forecasts);
        }
      }
    }

    // Compute CO_Rate for forecast data
    const allData = getProcessedData();
    const forecastCOPoints = allData.filter(
      d => d.DataType === 'Forecast' && d.MetricName === 'ChargeOffNBVUSD'
    );
    const forecastRevenuePoints = allData.filter(
      d => d.DataType === 'Forecast' && d.MetricName === 'StoreProjectedRevenueUSD'
    );

    const forecastRatePoints = forecastCOPoints
      .map(coPoint => {
        const revenuePoint = forecastRevenuePoints.find(
          r =>
            r.AgreementVintage.getTime() === coPoint.AgreementVintage.getTime() &&
            r.AppChannel === coPoint.AppChannel &&
            r.MonthSinceOrigination === coPoint.MonthSinceOrigination
        );

        if (revenuePoint && revenuePoint.Value !== 0) {
          return {
            ...coPoint,
            Value: coPoint.Value / revenuePoint.Value,
            MetricName: 'CO_Rate' as const,
          };
        }
        return null;
      })
      .filter((p): p is NonNullable<typeof p> => p !== null);

    addForecastData(forecastRatePoints);

    // Compute cumulative metrics
    const cumulativeData = computeCumulativeMetrics(getProcessedData());
    addForecastData(cumulativeData);

    updateDataStats();
  }, []);

  const handleFileUpload = useCallback(
    async (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (!file) return;

      setUploadStatus({ type: 'loading', message: 'Reading file...' });

      try {
        const arrayBuffer = await file.arrayBuffer();
        const workbook = XLSX.read(arrayBuffer, { type: 'array' });

        // Get the first sheet
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];

        // Convert to JSON
        const jsonData = XLSX.utils.sheet_to_json<Record<string, any>>(worksheet);

        // Map to RawPortfolioData format
        const rawData: RawPortfolioData[] = jsonData.map(row => ({
          AgreementVintage: String(row.AgreementVintage || row['Agreement Vintage'] || ''),
          MonthSinceOrigination: Number(row.MonthSinceOrigination || row['MonthSinc'] || row['Month Since Origination'] || 0),
          MonthEnding: String(row.MonthEnding || row['Month Ending'] || ''),
          AppChannel: (row.AppChannel || row['App Channel'] || 'ECommerce') as AppChannel,
          StoreProjectedRevenueUSD: row.StoreProjectedRevenueUSD ?? null,
          NewAgreementDeliveryValueUSD: row.NewAgreementDeliveryValueUSD ?? null,
          ReturnValueUSD: row.ReturnValueUSD ?? null,
          EarlyPayoutValueUSD: row.EarlyPayoutValueUSD ?? null,
          FullPayoutValueUSD: row.FullPayoutValueUSD ?? null,
          NetChargeOfValueUSD: row.NetChargeOfValueUSD ?? null,
          NetChargeOfNBVUSD: row.NetChargeOfNBVUSD ?? null,
          OldMoneyUSD: row.OldMoneyUSD ?? null,
          NewMoneyUSD: row.NewMoneyUSD ?? null,
          EarlyPayoutRevenueUSD: row.EarlyPayoutRevenueUSD ?? null,
          RiskAdjustedMargin: row.RiskAdjustedMargin ?? null,
          ChargeOffNBVUSD: row.ChargeOffNBVUSD ?? null,
          RecoveryChargeOfNBVUSD: row.RecoveryChargeOfNBVUSD ?? null,
          ChargeOfValueUSD: row.ChargeOfValueUSD ?? null,
          RecoveryChargeOfValueUSD: row.RecoveryChargeOfValueUSD ?? null,
        }));

        // Validate data
        const validRows = rawData.filter(
          row =>
            row.AgreementVintage &&
            row.MonthEnding &&
            (row.ChargeOffNBVUSD !== null || row.StoreProjectedRevenueUSD !== null)
        );

        if (validRows.length === 0) {
          throw new Error('No valid data rows found. Please check your file format.');
        }

        // Process the data
        processUploadedData(validRows);

        setUploadStatus({
          type: 'success',
          message: `Successfully loaded ${validRows.length} rows`,
          rowCount: validRows.length,
        });
      } catch (error) {
        setUploadStatus({
          type: 'error',
          message: error instanceof Error ? error.message : 'Failed to process file',
        });
      }

      // Reset file input
      event.target.value = '';
    },
    [processUploadedData]
  );

  const loadSampleData = useCallback(() => {
    setUploadStatus({ type: 'loading', message: 'Loading sample data...' });

    const sampleData = generateSampleData();
    processUploadedData(sampleData);

    setUploadStatus({
      type: 'success',
      message: `Loaded ${sampleData.length} sample data rows`,
      rowCount: sampleData.length,
    });
  }, [processUploadedData]);

  // Initialize stats on mount
  useState(() => {
    updateDataStats();
  });

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Data Upload</h1>
          <p className="page-subtitle">
            Upload portfolio data from Excel files or load sample data for demonstration
          </p>
        </div>
      </div>

      {/* Upload Area */}
      <div className="card" style={{ marginBottom: '1.5rem' }}>
        <div className="card-header">
          <h3 className="card-title">Upload Data File</h3>
        </div>

        <div
          style={{
            border: '2px dashed #e2e8f0',
            borderRadius: '0.5rem',
            padding: '2rem',
            textAlign: 'center',
            backgroundColor: '#f8fafc',
          }}
        >
          <FileSpreadsheet size={48} color="#94a3b8" style={{ marginBottom: '1rem' }} />
          <p style={{ fontSize: '0.875rem', color: '#64748b', marginBottom: '1rem' }}>
            Upload an Excel file (.xlsx, .xls) with portfolio data
          </p>

          <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center' }}>
            <label className="btn btn-primary" style={{ cursor: 'pointer' }}>
              <Upload size={16} />
              Choose File
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleFileUpload}
                style={{ display: 'none' }}
              />
            </label>

            <button className="btn btn-secondary" onClick={loadSampleData}>
              <RefreshCw size={16} />
              Load Sample Data
            </button>
          </div>
        </div>

        {/* Upload Status */}
        {uploadStatus.type !== 'idle' && (
          <div
            style={{
              marginTop: '1rem',
              padding: '0.75rem',
              borderRadius: '0.375rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              backgroundColor:
                uploadStatus.type === 'success'
                  ? '#d9ead3'
                  : uploadStatus.type === 'error'
                  ? '#fee2e2'
                  : '#f3f4f6',
              color:
                uploadStatus.type === 'success'
                  ? '#166534'
                  : uploadStatus.type === 'error'
                  ? '#dc2626'
                  : '#64748b',
            }}
          >
            {uploadStatus.type === 'loading' && (
              <div className="spinner" style={{ width: 16, height: 16 }} />
            )}
            {uploadStatus.type === 'success' && <Check size={16} />}
            {uploadStatus.type === 'error' && <AlertCircle size={16} />}
            <span style={{ fontSize: '0.875rem' }}>{uploadStatus.message}</span>
          </div>
        )}
      </div>

      {/* Data Stats */}
      {dataStats && (
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Current Data Summary</h3>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1.5rem' }}>
            <div>
              <div style={{ fontSize: '0.75rem', color: '#64748b', marginBottom: '0.25rem' }}>
                Total Raw Rows
              </div>
              <div style={{ fontSize: '1.25rem', fontWeight: 600 }}>{dataStats.totalRows}</div>
            </div>

            <div>
              <div style={{ fontSize: '0.75rem', color: '#64748b', marginBottom: '0.25rem' }}>
                Channels
              </div>
              <div style={{ fontSize: '1.25rem', fontWeight: 600 }}>
                {dataStats.channels.join(', ')}
              </div>
            </div>

            <div>
              <div style={{ fontSize: '0.75rem', color: '#64748b', marginBottom: '0.25rem' }}>
                Vintage Range
              </div>
              <div style={{ fontSize: '1.25rem', fontWeight: 600 }}>{dataStats.vintageRange}</div>
            </div>

            <div>
              <div style={{ fontSize: '0.75rem', color: '#64748b', marginBottom: '0.25rem' }}>
                Observed Data Points
              </div>
              <div style={{ fontSize: '1.25rem', fontWeight: 600, color: '#22c55e' }}>
                {dataStats.observedPoints}
              </div>
            </div>

            <div>
              <div style={{ fontSize: '0.75rem', color: '#64748b', marginBottom: '0.25rem' }}>
                Forecast Data Points
              </div>
              <div style={{ fontSize: '1.25rem', fontWeight: 600, color: '#f59e0b' }}>
                {dataStats.forecastPoints}
              </div>
            </div>

            <div>
              <div style={{ fontSize: '0.75rem', color: '#64748b', marginBottom: '0.25rem' }}>
                Total Processed Points
              </div>
              <div style={{ fontSize: '1.25rem', fontWeight: 600 }}>
                {dataStats.observedPoints + dataStats.forecastPoints}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Expected File Format */}
      <div className="card" style={{ marginTop: '1.5rem' }}>
        <div className="card-header">
          <h3 className="card-title">Expected File Format</h3>
        </div>

        <div style={{ fontSize: '0.8125rem', color: '#64748b' }}>
          <p style={{ marginBottom: '1rem' }}>
            Your Excel file should contain the following columns (case-sensitive):
          </p>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8125rem' }}>
              <thead>
                <tr style={{ backgroundColor: '#f1f5f9' }}>
                  <th style={{ padding: '0.5rem', textAlign: 'left', borderBottom: '1px solid #e2e8f0' }}>
                    Column Name
                  </th>
                  <th style={{ padding: '0.5rem', textAlign: 'left', borderBottom: '1px solid #e2e8f0' }}>
                    Type
                  </th>
                  <th style={{ padding: '0.5rem', textAlign: 'left', borderBottom: '1px solid #e2e8f0' }}>
                    Required
                  </th>
                  <th style={{ padding: '0.5rem', textAlign: 'left', borderBottom: '1px solid #e2e8f0' }}>
                    Description
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td style={{ padding: '0.5rem', borderBottom: '1px solid #e2e8f0', fontFamily: 'monospace' }}>
                    AgreementVintage
                  </td>
                  <td style={{ padding: '0.5rem', borderBottom: '1px solid #e2e8f0' }}>Date</td>
                  <td style={{ padding: '0.5rem', borderBottom: '1px solid #e2e8f0' }}>Yes</td>
                  <td style={{ padding: '0.5rem', borderBottom: '1px solid #e2e8f0' }}>
                    Origination month (e.g., "8/31/2025 0:00")
                  </td>
                </tr>
                <tr>
                  <td style={{ padding: '0.5rem', borderBottom: '1px solid #e2e8f0', fontFamily: 'monospace' }}>
                    MonthSinceOrigination
                  </td>
                  <td style={{ padding: '0.5rem', borderBottom: '1px solid #e2e8f0' }}>Integer</td>
                  <td style={{ padding: '0.5rem', borderBottom: '1px solid #e2e8f0' }}>Yes</td>
                  <td style={{ padding: '0.5rem', borderBottom: '1px solid #e2e8f0' }}>
                    Age in months (0-25)
                  </td>
                </tr>
                <tr>
                  <td style={{ padding: '0.5rem', borderBottom: '1px solid #e2e8f0', fontFamily: 'monospace' }}>
                    MonthEnding
                  </td>
                  <td style={{ padding: '0.5rem', borderBottom: '1px solid #e2e8f0' }}>Date</td>
                  <td style={{ padding: '0.5rem', borderBottom: '1px solid #e2e8f0' }}>Yes</td>
                  <td style={{ padding: '0.5rem', borderBottom: '1px solid #e2e8f0' }}>
                    Performance month
                  </td>
                </tr>
                <tr>
                  <td style={{ padding: '0.5rem', borderBottom: '1px solid #e2e8f0', fontFamily: 'monospace' }}>
                    AppChannel
                  </td>
                  <td style={{ padding: '0.5rem', borderBottom: '1px solid #e2e8f0' }}>String</td>
                  <td style={{ padding: '0.5rem', borderBottom: '1px solid #e2e8f0' }}>Yes</td>
                  <td style={{ padding: '0.5rem', borderBottom: '1px solid #e2e8f0' }}>
                    "ECommerce" or "InStore"
                  </td>
                </tr>
                <tr>
                  <td style={{ padding: '0.5rem', borderBottom: '1px solid #e2e8f0', fontFamily: 'monospace' }}>
                    StoreProjectedRevenueUSD
                  </td>
                  <td style={{ padding: '0.5rem', borderBottom: '1px solid #e2e8f0' }}>Number</td>
                  <td style={{ padding: '0.5rem', borderBottom: '1px solid #e2e8f0' }}>No</td>
                  <td style={{ padding: '0.5rem', borderBottom: '1px solid #e2e8f0' }}>
                    Revenue value (positive)
                  </td>
                </tr>
                <tr>
                  <td style={{ padding: '0.5rem', borderBottom: '1px solid #e2e8f0', fontFamily: 'monospace' }}>
                    ChargeOffNBVUSD
                  </td>
                  <td style={{ padding: '0.5rem', borderBottom: '1px solid #e2e8f0' }}>Number</td>
                  <td style={{ padding: '0.5rem', borderBottom: '1px solid #e2e8f0' }}>No</td>
                  <td style={{ padding: '0.5rem', borderBottom: '1px solid #e2e8f0' }}>
                    Charge-off value (signed, typically negative)
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
