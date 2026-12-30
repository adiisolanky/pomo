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
        color: '#B0ADBF',
        boxWidth: 10,
        boxHeight: 10,
        usePointStyle: true,
        pointStyle: 'circle',
        padding: 16,
        font: {
          family: 'Inter, sans-serif',
          size: 12,
        },
      },
    },
    tooltip: {
      backgroundColor: '#1C1C26',
      borderColor: 'rgba(244, 241, 248, 0.14)',
      borderWidth: 1,
      titleColor: '#F4F1F8',
      bodyColor: '#B0ADBF',
      padding: 12,
      cornerRadius: 10,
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
      grid: {
        display: false,
      },
      border: {
        color: 'rgba(244, 241, 248, 0.08)',
      },
      ticks: {
        color: '#7F7C91',
        font: {
          family: 'Inter, sans-serif',
          size: 11.5,
        },
        maxRotation: 0,
        autoSkipPadding: 14,
      },
    },
    y: {
      beginAtZero: true,
      grid: {
        color: 'rgba(244, 241, 248, 0.06)',
      },
      border: {
        display: false,
      },
      ticks: {
        color: '#7F7C91',
        font: {
          family: 'Inter, sans-serif',
          size: 11.5,
        },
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
        backgroundColor: '#B8A5FF',
        borderRadius: 7,
        maxBarThickness: 28,
      },
    ];
    if (hasPartner) {
      datasets.push({
        label: partnerName,
        data: toHours(series?.partnerMinutes),
        backgroundColor: '#F4B8CC',
        borderRadius: 7,
        maxBarThickness: 28,
      });
    }

    const data = {
      labels: keys.map((k) => formatShortDay(k)),
      datasets,
    };

    return (
      <div className="chart-wrapper">
        <Bar data={data} options={BASE_OPTIONS} />
      </div>
    );
  }

  // Monthly line chart
  const datasets = [
    {
      label: hasPartner ? 'Combined' : userName,
      data: toHours(hasPartner ? series?.combinedMinutes : series?.userMinutes),
      borderColor: '#B8A5FF',
      backgroundColor: 'rgba(184, 165, 255, 0.14)',
      fill: true,
      tension: 0.35,
      pointRadius: 2.5,
      pointHoverRadius: 5,
      borderWidth: 2,
    },
  ];

  if (hasPartner) {
    datasets.push(
      {
        label: userName,
        data: toHours(series?.userMinutes),
        borderColor: 'rgba(184, 165, 255, 0.55)',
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
        borderColor: '#F4B8CC',
        backgroundColor: 'rgba(244, 184, 204, 0.08)',
        fill: false,
        tension: 0.35,
        pointRadius: 2,
        pointHoverRadius: 5,
        borderWidth: 2,
      }
    );
  }

  const data = {
    labels: keys.map((k) => formatMonthDay(k)),
    datasets,
  };

  return (
    <div className="chart-wrapper">
      <Line data={data} options={BASE_OPTIONS} />
    </div>
  );
}
