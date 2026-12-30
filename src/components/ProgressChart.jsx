import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  LineElement,
  PointElement,
  Filler,
  Tooltip,
  Legend,
} from 'chart.js';
import { Bar, Line } from 'react-chartjs-2';
import { formatShortDay, formatMonthDay } from '../utils/dateUtils';

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  LineElement,
  PointElement,
  Filler,
  Tooltip,
  Legend
);

const BASE_OPTIONS = {
  responsive: true,
  maintainAspectRatio: false,
  interaction: {
    mode: 'index',
    intersect: false,
  },
  plugins: {
    legend: {
      position: 'top',
      align: 'end',
      labels: {
        color: '#5A6F82',
        boxWidth: 9,
        boxHeight: 9,
        usePointStyle: true,
        pointStyle: 'circle',
        padding: 14,
        font: {
          family: 'DM Sans, sans-serif',
          size: 12,
        },
      },
    },
    tooltip: {
      backgroundColor: '#FFFFFF',
      borderColor: '#D1E0EE',
      borderWidth: 1,
      titleColor: '#203040',
      bodyColor: '#5A6F82',
      padding: 11,
      cornerRadius: 8,
      callbacks: {
        label(ctx) {
          const val = Number(ctx.raw || 0);
          return ` ${ctx.dataset.label}: ${val.toFixed(val >= 10 ? 1 : 2)} h`;
        },
      },
    },
  },
  scales: {
    x: {
      grid: { display: false },
      border: { color: '#E1EBF4' },
      ticks: {
        color: '#8A9DB0',
        font: { family: 'DM Sans, sans-serif', size: 11.5 },
        maxRotation: 0,
        autoSkipPadding: 14,
      },
    },
    y: {
      beginAtZero: true,
      grid: { color: '#EEF4FA' },
      border: { display: false },
      ticks: {
        color: '#8A9DB0',
        font: { family: 'DM Sans, sans-serif', size: 11.5 },
        callback(value) {
          return `${value}h`;
        },
      },
    },
  },
};

export default function ProgressChart({
  variant = 'weekly',
  series,
  userName = 'You',
  partnerName = 'Partner',
  hasPartner = false,
}) {
  const keys = series?.keys || [];
  const toHours = (arr = []) => arr.map((mins) => Number(((mins || 0) / 60).toFixed(2)));

  if (variant === 'weekly') {
    const datasets = [
      {
        label: userName,
        data: toHours(series?.userMinutes),
        backgroundColor: '#6B9DC8',
        borderRadius: 6,
        maxBarThickness: 26,
      },
    ];
    if (hasPartner) {
      datasets.push({
        label: partnerName,
        data: toHours(series?.partnerMinutes),
        backgroundColor: '#B5D2EA',
        borderRadius: 6,
        maxBarThickness: 26,
      });
    }

    return (
      <div className="chart-wrapper">
        <Bar data={{ labels: keys.map((k) => formatShortDay(k)), datasets }} options={BASE_OPTIONS} />
      </div>
    );
  }

  const datasets = [
    {
      label: hasPartner ? 'Combined' : userName,
      data: toHours(hasPartner ? series?.combinedMinutes : series?.userMinutes),
      borderColor: '#5D92C1',
      backgroundColor: 'rgba(93, 146, 193, 0.12)',
      fill: true,
      tension: 0.35,
      pointRadius: 2,
      pointHoverRadius: 5,
      borderWidth: 2,
    },
  ];

  if (hasPartner) {
    datasets.push(
      {
        label: userName,
        data: toHours(series?.userMinutes),
        borderColor: '#9AC0DF',
        borderDash: [4, 4],
        fill: false,
        tension: 0.35,
        pointRadius: 0,
        pointHoverRadius: 4,
        borderWidth: 1.5,
      },
      {
        label: partnerName,
        data: toHours(series?.partnerMinutes),
        borderColor: '#6BA69D',
        fill: false,
        tension: 0.35,
        pointRadius: 2,
        pointHoverRadius: 5,
        borderWidth: 1.8,
      }
    );
  }

  return (
    <div className="chart-wrapper">
      <Line data={{ labels: keys.map((k) => formatMonthDay(k)), datasets }} options={BASE_OPTIONS} />
    </div>
  );
}
