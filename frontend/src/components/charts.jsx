import {
  Chart as ChartJS,
  ArcElement,
  BarElement,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  Legend,
  Filler,
} from 'chart.js';

ChartJS.register(
  ArcElement,
  BarElement,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  Legend,
  Filler
);

ChartJS.defaults.font.family = "'Segoe UI', system-ui, -apple-system, sans-serif";
ChartJS.defaults.color = '#64748b';

export const BLUE = '#1d4ed8';
export const BLUE_SOFT = 'rgba(29, 78, 216, 0.15)';
export const TEAL = '#0e9f8e';
export const AMBER = '#f0a72c';
export const RED = '#dc3549';

export { Bar, Line, Doughnut } from 'react-chartjs-2';
