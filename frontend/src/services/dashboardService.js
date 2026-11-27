import api from './api';
export const getDashboard = (params) => api.get('/dashboard', { params }).then((r) => r.data.data);
