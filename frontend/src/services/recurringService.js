import api from './api';

const unwrap = (r) => r.data.data;
export const listRecurring = () => api.get('/recurring').then(unwrap);
export const createRecurring = (body) => api.post('/recurring', body).then(unwrap);
export const updateRecurring = (id, body) => api.put(`/recurring/${id}`, body).then(unwrap);
export const deleteRecurring = (id) => api.delete(`/recurring/${id}`).then(unwrap);
export const generateDue = () => api.post('/recurring/generate-due').then(unwrap);
