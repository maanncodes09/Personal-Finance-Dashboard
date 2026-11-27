import api from './api';

const unwrap = (r) => r.data.data;
export const listTransactions = (params) => api.get('/transactions', { params }).then(unwrap);
export const getCategories = () => api.get('/transactions/meta/categories').then(unwrap);
export const createTransaction = (body) => api.post('/transactions', body).then(unwrap);
export const updateTransaction = (id, body) => api.put(`/transactions/${id}`, body).then(unwrap);
export const deleteTransaction = (id) => api.delete(`/transactions/${id}`).then(unwrap);
