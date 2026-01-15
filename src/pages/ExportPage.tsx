import { useState, useMemo } from 'react';
import { Download, FileSpreadsheet, Eye, Info } from 'lucide-react';
import {
  MetricName,
  AppChannel,
  METRIC_CONFIG,
  MAX_AGE,
  BLEND_WINDOW,
  MODEL_VERSION,
  TEMPLATE_VERSION,
} from '../types';
import {
  getUniqueChannels,
  getProcessedData,
  buildVintageMonthMatrix,
} from '../services/dataService';
import {
  exportFullMatrix,
  exportSingleMetric,
  getMatrixPreview,
} from '../services/exportService';
import { formatMetricValue } from '../utils/formatUtils';
import { formatMonthYear } from '../utils/dateUtils';

const METRICS: { value: MetricName; label: string }[] = [
  { value: 'ChargeOffNBVUSD', label: 'Charge-Off NBV (USD)' },
  { value: 'StoreProjectedRevenueUSD', label: 'Store Projected Revenue (USD)' },
  { value: 'CO_Rate', label: 'CO Rate (ChargeOff / Revenue)' },
];

export default function ExportPage() {
  const [selectedChannel, setSelectedChannel] = useState<AppChannel>('ECommerce');
  const [selectedMetric, setSelectedMetric] = useState<MetricName>('ChargeOffNBVUSD');
  const [showPreview, setShowPreview] = useState(true);
  const [isExporting, setIsExporting] = useState(false);

  const uniqueChannels = useMemo(() => getUniqueChannels(), []);

  // Get matrix preview data
  const previewData = useMemo(() => {
    return getMatrixPreview(selectedChannel, selectedMetric, 12, 10);
  }, [selectedChannel, selectedMetric]);

  // Get full matrix stats
  const matrixStats = useMemo(() => {
    const data = getProcessedData();
    const matrix = buildVintageMonthMatrix(data, selectedChannel, selectedMetric);

    let observedCount = 0;
    let forecastCount = 0;

    matrix.cells.forEach(cell => {
      if (cell.value !== null) {
        if (cell.dataType === 'Observed') observedCount++;
        else if (cell.dataType === 'Forecast') forecastCount++;
      }
    });

    return {
      vintageCount: matrix.vintages.length,
      monthEndingCount: matrix.monthEndings.length,
      totalCells: matrix.vintages.length * matrix.monthEndings.length,
      observedCells: observedCount,
      forecastCells: forecastCount,
    };
  }, [selectedChannel, selectedMetric]);

  const handleExportFull = async () => {
    setIsExporting(true);
    try {
      // Small delay to show loading state
      await new Promise(resolve => setTimeout(resolve, 100));
      exportFullMatrix(null);
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportSingle = async () => {
    setIsExporting(true);
    try {
      await new Promise(resolve => setTimeout(resolve, 100));
      exportSingleMetric(selectedChannel, selectedMetric, null);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Export Vintage × Month Matrix</h1>
          <p className="page-subtitle">
            Export spreadsheet with vintages as columns and performance months as rows
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.75rem' }}>
          <button
            className="btn btn-secondary"
            onClick={handleExportSingle}
            disabled={isExporting}
          >
            <Download size={16} />
            Export Current View
          </button>
          <button
            className="btn btn-primary"
            onClick={handleExportFull}
            disabled={isExporting}
          >
            <FileSpreadsheet size={16} />
            Export Full Matrix (All Tabs)
          </button>
        </div>
      </div>

      {/* Export Configuration */}
      <div className="filters-bar">
        <div className="filter-group">
          <label className="filter-label">App Channel</label>
          <select
            className="filter-select"
            value={selectedChannel}
            onChange={e => setSelectedChannel(e.target.value as AppChannel)}
          >
            {uniqueChannels.map(ch => (
              <option key={ch} value={ch}>
                {ch}
              </option>
            ))}
          </select>
        </div>

        <div className="filter-group">
          <label className="filter-label">Metric</label>
          <select
            className="filter-select"
            value={selectedMetric}
            onChange={e => setSelectedMetric(e.target.value as MetricName)}
            style={{ minWidth: '250px' }}
          >
            {METRICS.map(m => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        </div>

        <div className="filter-group">
          <label className="filter-label">Show Preview</label>
          <div className="toggle-group">
            <div
              className={`toggle-switch ${showPreview ? 'active' : ''}`}
              onClick={() => setShowPreview(!showPreview)}
            />
            <span style={{ fontSize: '0.875rem', color: '#64748b' }}>
              {showPreview ? 'On' : 'Off'}
            </span>
          </div>
        </div>
      </div>

      {/* Matrix Stats */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '1rem', marginBottom: '1rem' }}>
        <div className="card" style={{ padding: '1rem', textAlign: 'center' }}>
          <div style={{ fontSize: '1.5rem', fontWeight: 600, color: '#3b82f6' }}>
            {matrixStats.vintageCount}
          </div>
          <div style={{ fontSize: '0.8125rem', color: '#64748b' }}>Vintages</div>
        </div>
        <div className="card" style={{ padding: '1rem', textAlign: 'center' }}>
          <div style={{ fontSize: '1.5rem', fontWeight: 600, color: '#3b82f6' }}>
            {matrixStats.monthEndingCount}
          </div>
          <div style={{ fontSize: '0.8125rem', color: '#64748b' }}>Performance Months</div>
        </div>
        <div className="card" style={{ padding: '1rem', textAlign: 'center' }}>
          <div style={{ fontSize: '1.5rem', fontWeight: 600, color: '#22c55e' }}>
            {matrixStats.observedCells}
          </div>
          <div style={{ fontSize: '0.8125rem', color: '#64748b' }}>Observed Cells</div>
        </div>
        <div className="card" style={{ padding: '1rem', textAlign: 'center' }}>
          <div style={{ fontSize: '1.5rem', fontWeight: 600, color: '#f59e0b' }}>
            {matrixStats.forecastCells}
          </div>
          <div style={{ fontSize: '0.8125rem', color: '#64748b' }}>Forecast Cells</div>
        </div>
        <div className="card" style={{ padding: '1rem', textAlign: 'center' }}>
          <div style={{ fontSize: '1.5rem', fontWeight: 600, color: '#64748b' }}>
            {matrixStats.totalCells}
          </div>
          <div style={{ fontSize: '0.8125rem', color: '#64748b' }}>Total Cells</div>
        </div>
      </div>

      {/* Matrix Preview */}
      {showPreview && (
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">
              <Eye size={16} style={{ marginRight: '0.5rem' }} />
              Matrix Preview
            </h3>
            <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
              <div className="data-status">
                <div style={{ width: 16, height: 16, backgroundColor: '#d9ead3', borderRadius: 2 }} />
                <span>Observed</span>
              </div>
              <div className="data-status">
                <div style={{ width: 16, height: 16, backgroundColor: '#fff2cc', borderRadius: 2 }} />
                <span>Forecast</span>
              </div>
            </div>
          </div>

          <div className="matrix-preview">
            <table className="matrix-table">
              <thead>
                <tr>
                  {previewData.headers.map((header, i) => (
                    <th key={i}>{header}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {previewData.rows.map((row, rowIndex) => (
                  <tr key={rowIndex}>
                    <td>{row.monthEnding}</td>
                    {row.values.map((cell, colIndex) => (
                      <td
                        key={colIndex}
                        className={cell.dataType ? cell.dataType.toLowerCase() : ''}
                      >
                        {cell.value !== null
                          ? formatMetricValue(cell.value, selectedMetric)
                          : ''}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div style={{ padding: '0.75rem', fontSize: '0.8125rem', color: '#64748b', borderTop: '1px solid #e2e8f0' }}>
            Showing last {previewData.rows.length} months × {previewData.headers.length - 1} vintages (preview limited)
          </div>
        </div>
      )}

      {/* Export Information */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">
            <Info size={16} style={{ marginRight: '0.5rem' }} />
            Export Information
          </h3>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2rem' }}>
          <div>
            <h4 style={{ fontSize: '0.875rem', fontWeight: 600, marginBottom: '0.75rem' }}>
              Full Export Contents
            </h4>
            <ul style={{ fontSize: '0.8125rem', color: '#64748b', listStyle: 'disc', paddingLeft: '1.25rem' }}>
              <li>Tab 1-2: Charge-Off NBV (ECommerce, InStore)</li>
              <li>Tab 3-4: Store Projected Revenue (ECommerce, InStore)</li>
              <li>Tab 5-6: CO Rate (ECommerce, InStore)</li>
              <li>Tab 7: Metadata (export info, parameters, legend)</li>
            </ul>
          </div>

          <div>
            <h4 style={{ fontSize: '0.875rem', fontWeight: 600, marginBottom: '0.75rem' }}>
              Export Features
            </h4>
            <ul style={{ fontSize: '0.8125rem', color: '#64748b', listStyle: 'disc', paddingLeft: '1.25rem' }}>
              <li>Freeze panes (top row + left column)</li>
              <li>Conditional formatting (green = observed, yellow = forecast)</li>
              <li>Proper number formatting per metric type</li>
              <li>MMM-YYYY date formatting for headers</li>
              <li>Metadata tab with export parameters</li>
            </ul>
          </div>
        </div>

        <div style={{ marginTop: '1.5rem', paddingTop: '1rem', borderTop: '1px solid #e2e8f0' }}>
          <h4 style={{ fontSize: '0.875rem', fontWeight: 600, marginBottom: '0.75rem' }}>
            Model Parameters
          </h4>
          <div style={{ display: 'flex', gap: '2rem', fontSize: '0.8125rem' }}>
            <div>
              <span style={{ color: '#64748b' }}>MAX_AGE:</span>{' '}
              <span style={{ fontWeight: 500 }}>{MAX_AGE} months</span>
            </div>
            <div>
              <span style={{ color: '#64748b' }}>BLEND_WINDOW:</span>{' '}
              <span style={{ fontWeight: 500 }}>{BLEND_WINDOW} months</span>
            </div>
            <div>
              <span style={{ color: '#64748b' }}>Model Version:</span>{' '}
              <span style={{ fontWeight: 500 }}>{MODEL_VERSION}</span>
            </div>
            <div>
              <span style={{ color: '#64748b' }}>Template Version:</span>{' '}
              <span style={{ fontWeight: 500 }}>{TEMPLATE_VERSION}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
