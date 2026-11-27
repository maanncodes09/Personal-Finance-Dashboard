import api from './api';

const unwrap = (r) => r.data.data;
export const getGoals = () => api.get('/goals').then(unwrap);
export const createGoal = (body) => api.post('/goals', body).then(unwrap);
export const updateGoal = (id, body) => api.put(`/goals/${id}`, body).then(unwrap);
export const addContribution = (id, body) => api.post(`/goals/${id}/contributions`, body).then(unwrap);
export const deleteGoal = (id) => api.delete(`/goals/${id}`).then(unwrap);
export const getTradeOff = (id, change) => api.get(`/goals/${id}/tradeoff`, { params: { change } }).then(unwrap);
