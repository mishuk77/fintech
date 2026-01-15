import { MetricName, VintageCurve, ChartDataPoint, METRIC_CONFIG } from '../types';
import { formatMetricValue } from '../utils/formatUtils';
import { formatMonthYear } from '../utils/dateUtils';

interface TooltipItem {
  vintageKey: string;
  color: string;
  value: number;
  dataType: 'Observed' | 'Forecast';
  curve?: VintageCurve;
  point?: ChartDataPoint;
}

interface CustomTooltipProps {
  items: TooltipItem[];
  age: number;
  metricName: MetricName;
}

export default function CustomTooltip({ items, age, metricName }: CustomTooltipProps) {
  if (items.length === 0) return null;

  // Filter out template items and items without valid data
  const validItems = items.filter(item => item.curve && item.point);

  if (validItems.length === 0) return null;

  return (
    <div className="tooltip-custom">
      <div style={{ marginBottom: '0.5rem', fontWeight: 600, fontSize: '0.875rem' }}>
        Age: {age} months
      </div>

      {validItems.slice(0, 5).map((item, index) => {
        const { curve, point, color, value, dataType } = item;

        if (!curve || !point) return null;

        return (
          <div
            key={index}
            style={{
              padding: '0.5rem 0',
              borderTop: index > 0 ? '1px solid #e2e8f0' : undefined,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
              <div
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: 2,
                  backgroundColor: color,
                }}
              />
              <span style={{ fontWeight: 500 }}>
                {formatMonthYear(curve.agreementVintage)}
              </span>
              <span
                className={`tooltip-badge ${dataType.toLowerCase()}`}
              >
                {dataType}
              </span>
            </div>

            <div className="tooltip-row">
              <span className="tooltip-label">Channel</span>
              <span className="tooltip-value">{curve.appChannel}</span>
            </div>

            <div className="tooltip-row">
              <span className="tooltip-label">Month Ending</span>
              <span className="tooltip-value">{formatMonthYear(point.monthEnding)}</span>
            </div>

            <div className="tooltip-row">
              <span className="tooltip-label">{METRIC_CONFIG[metricName].label}</span>
              <span className="tooltip-value" style={{ color: value < 0 ? '#dc2626' : '#16a34a' }}>
                {formatMetricValue(value, metricName)}
              </span>
            </div>
          </div>
        );
      })}

      {validItems.length > 5 && (
        <div style={{ fontSize: '0.75rem', color: '#64748b', textAlign: 'center', paddingTop: '0.5rem' }}>
          + {validItems.length - 5} more vintages
        </div>
      )}
    </div>
  );
}
