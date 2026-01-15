import { Routes, Route, NavLink, Navigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { LineChart, FileSpreadsheet, Database, Settings } from 'lucide-react';
import VintageCurvesPage from './pages/VintageCurvesPage';
import ExportPage from './pages/ExportPage';
import DataUploadPage from './pages/DataUploadPage';
import {
  loadRawData,
  generateSampleData,
  generateForecastData,
  addForecastData,
  generateTemplateCurve,
  getProcessedData,
  computeCumulativeMetrics,
} from './services/dataService';

function App() {
  const [dataLoaded, setDataLoaded] = useState(false);

  useEffect(() => {
    // Load sample data on initial mount
    const sampleData = generateSampleData();
    loadRawData(sampleData);

    // Generate forecast data using templates
    const observedData = getProcessedData();

    // Generate forecasts for each channel and metric
    const channels: ('ECommerce' | 'InStore')[] = ['ECommerce', 'InStore'];
    const metrics: ('ChargeOffNBVUSD' | 'StoreProjectedRevenueUSD' | 'CO_Rate')[] = [
      'ChargeOffNBVUSD',
      'StoreProjectedRevenueUSD',
    ];

    for (const channel of channels) {
      for (const metric of metrics) {
        const template = generateTemplateCurve(observedData, channel, metric);
        const forecasts = generateForecastData(observedData, template, metric);
        addForecastData(forecasts);
      }
    }

    // Compute CO_Rate for forecast data points
    const allData = getProcessedData();
    const forecastCOPoints = allData.filter(
      d => d.DataType === 'Forecast' && d.MetricName === 'ChargeOffNBVUSD'
    );
    const forecastRevenuePoints = allData.filter(
      d => d.DataType === 'Forecast' && d.MetricName === 'StoreProjectedRevenueUSD'
    );

    // Match CO and Revenue points to compute rates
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

    setDataLoaded(true);
  }, []);

  return (
    <div className="app-container">
      <nav className="sidebar">
        <div className="sidebar-header">
          <h1>Portfolio Forecasting</h1>
          <p>Charge-Off Analysis Engine</p>
        </div>

        <NavLink
          to="/vintage-curves"
          className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
        >
          <LineChart size={18} />
          Vintage Curves
        </NavLink>

        <NavLink
          to="/export"
          className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
        >
          <FileSpreadsheet size={18} />
          Export Matrix
        </NavLink>

        <NavLink
          to="/data"
          className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
        >
          <Database size={18} />
          Data Upload
        </NavLink>
      </nav>

      <main className="main-content">
        {dataLoaded ? (
          <Routes>
            <Route path="/" element={<Navigate to="/vintage-curves" replace />} />
            <Route path="/vintage-curves" element={<VintageCurvesPage />} />
            <Route path="/export" element={<ExportPage />} />
            <Route path="/data" element={<DataUploadPage />} />
          </Routes>
        ) : (
          <div className="loading-spinner">
            <div className="spinner" />
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
