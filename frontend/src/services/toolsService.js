import api from './api';

const unwrap = (r) => r.data.data;
export const runWhatIf = (body) => api.post('/tools/what-if', body).then(unwrap);
export const listChallenges = (today) => api.get('/tools/challenges', { params: { today } }).then(unwrap);
export const createChallenge = (body) => api.post('/tools/challenges', body).then(unwrap);
export const deleteChallenge = (id) => api.delete(`/tools/challenges/${id}`).then(unwrap);
export const getSubscriptions = (today) => api.get('/tools/subscriptions', { params: { today, days: 30 } }).then(unwrap);
export const checkPurchase = (body) => api.post('/tools/purchase-check', body).then(unwrap);
export const getForecast = (today, months) => api.get('/tools/forecast', { params: { today, months } }).then(unwrap);
export const getHeatmap = (month, today) => api.get('/tools/heatmap', { params: { month, today } }).then(unwrap);
