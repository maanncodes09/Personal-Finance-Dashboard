import api from './api';

export const getMonthlyReport = (month) => api.get('/reports/monthly', { params: { month } }).then((r) => r.data.data);

// Authenticated download: the CSV endpoint needs the Bearer token, so a plain link will not work.
export async function downloadMonthlyCsv(month) {
  const res = await api.get('/reports/monthly.csv', { params: { month }, responseType: 'blob' });
  const url = URL.createObjectURL(res.data);
  const a = document.createElement('a');
  a.href = url;
  a.download = `transactions-${month}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
