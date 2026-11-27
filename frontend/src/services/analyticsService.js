import api from './api';

const unwrap = (r) => r.data.data;
export const getAnalytics = (params) => api.get('/analytics', { params }).then(unwrap);
export const getCategoryTransactions = (category, month) => api.get(`/analytics/category/${encodeURIComponent(category)}`, { params: { month } }).then(unwrap);
export const getInsights = (month) => api.get('/analytics/insights', { params: { month } }).then(unwrap);
export const getHealthScore = (month) => api.get('/health-score', { params: { month } }).then(unwrap);
