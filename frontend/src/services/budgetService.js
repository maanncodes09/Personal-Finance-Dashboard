import api from './api';

const unwrap = (r) => r.data.data;
export const getBudgets = (month) => api.get('/budgets', { params: { month } }).then(unwrap);
export const createBudget = (body) => api.post('/budgets', body).then(unwrap);
export const updateBudget = (id, body) => api.put(`/budgets/${id}`, body).then(unwrap);
export const deleteBudget = (id) => api.delete(`/budgets/${id}`).then(unwrap);
