import { useState, useMemo, useCallback } from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  ReferenceLine,
} from 'recharts';
import { Search, Eye, EyeOff, Download } from 'lucide-react';
import {
  FilterState,
  MetricName,
  AppChannel,
  ChartDataPoint,
  VintageCurve,
  METRIC_CONFIG,
  MAX_AGE,
} from '../types';
import {
  getProcessedData,
  buildVintageCurves,
  getUniqueVintages,
  getUniqueChannels,
  generateTemplateCurve,
  filterData,
} from '../services/dataService';
import { formatMetricValue } from '../utils/formatUtils';
import { formatMonthYear, createVintageKey } from '../utils/dateUtils';
import CustomTooltip from '../components/CustomTooltip';
import VintageSelector from '../components/VintageSelector';

const METRICS: { value: MetricName; label: string }[] = [
  { value: 'ChargeOffNBVUSD', label: 'ChargeOff NBV (USD) - Signed Negative' },
  { value: 'StoreProjectedRevenueUSD', label: 'Store Projected Revenue (USD) - Signed Positive' },
  { value: 'CO_Rate', label: 'CO Rate (ChargeOff / Revenue) - Signed Negative' },
  { value: 'CumulativeChargeOffNBVUSD', label: 'Cumulative ChargeOff NBV (USD)' },
  { value: 'CumulativeStoreProjectedRevenueUSD', label: 'Cumulative Revenue (USD)' },
  { value: 'CumulativeCO_Rate', label: 'Cumulative CO Rate' },
];

export default function VintageCurvesPage() {
  const [filters, setFilters] = useState<FilterState>({
    appChannel: 'All',
    metricName: 'ChargeOffNBVUSD',
    vintageRange: { start: null, end: null },
    maxMonthEnding: null,
    excludeSmallDenominators: false,
    minDenominator: 100000,
    highlightLatestN: null,
    showTemplate: false,
    selectedVintages: new Set<string>(),
  });

  const [hiddenCurves, setHiddenCurves] = useState<Set<string>>(new Set());

  // Get all data and build curves
  const allData = useMemo(() => getProcessedData(), []);
  const uniqueVintages = useMemo(() => getUniqueVintages(), []);
  const uniqueChannels = useMemo(() => getUniqueChannels(), []);

  // Filter data based on current filters
  const filteredData = useMemo(() => {
    return filterData(allData, filters);
  }, [allData, filters]);

  // Build vintage curves
  const vintageCurves = useMemo(() => {
    return buildVintageCurves(filteredData, filters.metricName);
  }, [filteredData, filters.metricName]);

  // Generate template curves
  const templateCurves = useMemo(() => {
    const templates: { channel: AppChannel; dataPoints: { age: number; value: number }[] }[] = [];

    if (filters.showTemplate) {
      const channels = filters.appChannel === 'All' ? uniqueChannels : [filters.appChannel as AppChannel];

      for (const channel of channels) {
        const template = generateTemplateCurve(allData, channel, filters.metricName);
        templates.push({
          channel,
          dataPoints: template.dataPoints,
        });
      }
    }

    return templates;
  }, [allData, filters.showTemplate, filters.appChannel, filters.metricName, uniqueChannels]);

  // Prepare chart data - transform curves into age-indexed format
  const chartData = useMemo(() => {
    const ageData: Record<number, Record<string, { value: number; dataType: 'Observed' | 'Forecast' }>> = {};

    for (let age = 0; age <= MAX_AGE; age++) {
      ageData[age] = {};
    }

    for (const curve of vintageCurves) {
      if (hiddenCurves.has(curve.vintageKey)) continue;

      for (const point of curve.dataPoints) {
        const key = `${curve.vintageKey}`;
        ageData[point.age][key] = {
          value: point.value,
          dataType: point.dataType,
        };
      }
    }

    // Add template data
    for (const template of templateCurves) {
      const templateKey = `Template_${template.channel}`;
      for (const point of template.dataPoints) {
        ageData[point.age][templateKey] = {
          value: point.value,
          dataType: 'Observed', // Template is always shown as observed style
        };
      }
    }

    return Object.entries(ageData)
      .map(([age, values]) => ({
        age: parseInt(age),
        ...values,
      }))
      .filter(d => Object.keys(d).length > 1); // Only include ages with data
  }, [vintageCurves, hiddenCurves, templateCurves]);

  // Get all curve metadata for rendering lines
  const curveMetadata = useMemo(() => {
    const metadata: {
      key: string;
      color: string;
      isTemplate: boolean;
      curve?: VintageCurve;
    }[] = [];

    for (const curve of vintageCurves) {
      if (!hiddenCurves.has(curve.vintageKey)) {
        metadata.push({
          key: curve.vintageKey,
          color: curve.color,
          isTemplate: false,
          curve,
        });
      }
    }

    // Add template curves
    for (const template of templateCurves) {
      metadata.push({
        key: `Template_${template.channel}`,
        color: '#6b7280',
        isTemplate: true,
      });
    }

    return metadata;
  }, [vintageCurves, hiddenCurves, templateCurves]);

  // Handlers
  const handleMetricChange = (metric: MetricName) => {
    setFilters(prev => ({ ...prev, metricName: metric }));
  };

  const handleChannelChange = (channel: AppChannel | 'All') => {
    setFilters(prev => ({ ...prev, appChannel: channel }));
  };

  const toggleCurveVisibility = (vintageKey: string) => {
    setHiddenCurves(prev => {
      const next = new Set(prev);
      if (next.has(vintageKey)) {
        next.delete(vintageKey);
      } else {
        next.add(vintageKey);
      }
      return next;
    });
  };

  const toggleShowTemplate = () => {
    setFilters(prev => ({ ...prev, showTemplate: !prev.showTemplate }));
  };

  const showAllCurves = () => {
    setHiddenCurves(new Set());
  };

  const hideAllCurves = () => {
    setHiddenCurves(new Set(vintageCurves.map(c => c.vintageKey)));
  };

  const highlightLatestN = (n: number) => {
    const sortedCurves = [...vintageCurves].sort(
      (a, b) => b.agreementVintage.getTime() - a.agreementVintage.getTime()
    );
    const latestKeys = new Set(sortedCurves.slice(0, n).map(c => c.vintageKey));
    const toHide = new Set(vintageCurves.filter(c => !latestKeys.has(c.vintageKey)).map(c => c.vintageKey));
    setHiddenCurves(toHide);
  };

  // Custom tooltip content
  const renderTooltip = useCallback((props: any) => {
    if (!props.active || !props.payload || props.payload.length === 0) {
      return null;
    }

    const age = props.label as number;
    const items = props.payload.map((entry: any) => {
      const curve = vintageCurves.find(c => c.vintageKey === entry.dataKey);
      const point = curve?.dataPoints.find(p => p.age === age);

      return {
        vintageKey: entry.dataKey,
        color: entry.color,
        value: entry.value,
        dataType: point?.dataType || 'Observed',
        curve,
        point,
      };
    });

    return <CustomTooltip items={items} age={age} metricName={filters.metricName} />;
  }, [vintageCurves, filters.metricName]);

  // Determine line styling for each curve segment
  const getLineProps = (curve: VintageCurve) => {
    // Check if curve has both observed and forecast points
    const hasObserved = curve.dataPoints.some(p => p.dataType === 'Observed');
    const hasForecast = curve.dataPoints.some(p => p.dataType === 'Forecast');

    // For now, we'll render solid lines with markers differentiated
    return {
      strokeDasharray: undefined,
      dot: (props: any) => {
        const dataPoint = curve.dataPoints.find(p => p.age === props.payload.age);
        const isForecast = dataPoint?.dataType === 'Forecast';

        return (
          <circle
            cx={props.cx}
            cy={props.cy}
            r={4}
            fill={isForecast ? 'white' : curve.color}
            stroke={curve.color}
            strokeWidth={2}
          />
        );
      },
    };
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Vintage Curves</h1>
          <p className="page-subtitle">
            Visualize charge-off and revenue curves by vintage with observed and forecasted data points
          </p>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="filters-bar">
        <div className="filter-group">
          <label className="filter-label">Metric</label>
          <select
            className="filter-select"
            value={filters.metricName}
            onChange={e => handleMetricChange(e.target.value as MetricName)}
            style={{ minWidth: '300px' }}
          >
            {METRICS.map(m => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        </div>

        <div className="filter-group">
          <label className="filter-label">App Channel</label>
          <select
            className="filter-select"
            value={filters.appChannel}
            onChange={e => handleChannelChange(e.target.value as AppChannel | 'All')}
          >
            <option value="All">All Channels</option>
            {uniqueChannels.map(ch => (
              <option key={ch} value={ch}>
                {ch}
              </option>
            ))}
          </select>
        </div>

        <div className="filter-group">
          <label className="filter-label">Show Template</label>
          <div className="toggle-group">
            <div
              className={`toggle-switch ${filters.showTemplate ? 'active' : ''}`}
              onClick={toggleShowTemplate}
            />
            <span style={{ fontSize: '0.875rem', color: '#64748b' }}>
              {filters.showTemplate ? 'On' : 'Off'}
            </span>
          </div>
        </div>

        <div className="filter-group">
          <label className="filter-label">Highlight Latest</label>
          <div className="highlight-latest-controls">
            <input
              type="number"
              className="highlight-input"
              min={1}
              max={vintageCurves.length}
              placeholder="N"
              onChange={e => {
                const n = parseInt(e.target.value);
                if (n > 0) highlightLatestN(n);
              }}
            />
            <span style={{ fontSize: '0.8125rem', color: '#64748b' }}>vintages</span>
          </div>
        </div>
      </div>

      {/* Chart */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">{METRIC_CONFIG[filters.metricName].label}</h3>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <div className="data-status">
              <span className="status-dot observed" />
              <span>Observed (solid)</span>
            </div>
            <div className="data-status">
              <span className="status-dot forecast" />
              <span>Forecast (hollow)</span>
            </div>
          </div>
        </div>

        <div className="chart-container">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={chartData}
              margin={{ top: 20, right: 30, left: 20, bottom: 20 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis
                dataKey="age"
                label={{ value: 'Month Since Origination', position: 'insideBottom', offset: -10 }}
                tick={{ fontSize: 12 }}
                domain={[0, MAX_AGE]}
              />
              <YAxis
                tickFormatter={value => formatMetricValue(value, filters.metricName)}
                tick={{ fontSize: 12 }}
                width={100}
              />
              <Tooltip content={renderTooltip} />

              {/* Reference line at 0 for signed metrics */}
              <ReferenceLine y={0} stroke="#94a3b8" strokeDasharray="3 3" />

              {/* Render lines for each curve */}
              {curveMetadata.map(meta => {
                if (meta.isTemplate) {
                  // Template curve - dashed gray
                  return (
                    <Line
                      key={meta.key}
                      type="monotone"
                      dataKey={`${meta.key}.value`}
                      stroke={meta.color}
                      strokeWidth={2}
                      strokeDasharray="8 4"
                      dot={false}
                      connectNulls
                      name={meta.key}
                    />
                  );
                }

                const curve = meta.curve!;

                return (
                  <Line
                    key={meta.key}
                    type="monotone"
                    dataKey={`${meta.key}.value`}
                    stroke={meta.color}
                    strokeWidth={2}
                    connectNulls
                    name={formatMonthYear(curve.agreementVintage)}
                    dot={(props: any) => {
                      if (!props.payload || props.payload[meta.key] === undefined) return null;

                      const dataType = props.payload[meta.key]?.dataType;
                      const isForecast = dataType === 'Forecast';

                      return (
                        <circle
                          key={`${meta.key}-${props.cx}-${props.cy}`}
                          cx={props.cx}
                          cy={props.cy}
                          r={4}
                          fill={isForecast ? 'white' : meta.color}
                          stroke={meta.color}
                          strokeWidth={2}
                        />
                      );
                    }}
                  />
                );
              })}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Legend Controls */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">Legend Controls</h3>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button className="btn btn-sm btn-secondary" onClick={showAllCurves}>
              <Eye size={14} /> Show All
            </button>
            <button className="btn btn-sm btn-secondary" onClick={hideAllCurves}>
              <EyeOff size={14} /> Hide All
            </button>
          </div>
        </div>

        <div className="legend-container">
          {vintageCurves.map(curve => {
            const isHidden = hiddenCurves.has(curve.vintageKey);
            const observedCount = curve.dataPoints.filter(p => p.dataType === 'Observed').length;
            const forecastCount = curve.dataPoints.filter(p => p.dataType === 'Forecast').length;

            return (
              <div
                key={curve.vintageKey}
                className={`legend-item ${isHidden ? 'disabled' : ''}`}
                onClick={() => toggleCurveVisibility(curve.vintageKey)}
              >
                <div
                  className="legend-marker observed"
                  style={{ backgroundColor: curve.color }}
                />
                <span>
                  {formatMonthYear(curve.agreementVintage)} ({curve.appChannel})
                </span>
                <span style={{ fontSize: '0.6875rem', color: '#94a3b8' }}>
                  {observedCount}O / {forecastCount}F
                </span>
              </div>
            );
          })}

          {/* Template legend items */}
          {templateCurves.map(template => (
            <div
              key={`template-${template.channel}`}
              className="legend-item"
              style={{ opacity: 1 }}
            >
              <div
                className="legend-marker forecast"
                style={{ borderColor: '#6b7280' }}
              />
              <span>Template ({template.channel})</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
