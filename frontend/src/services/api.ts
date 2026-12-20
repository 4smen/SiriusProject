import axios from 'axios';
import {
    LoginCredentials,
    RegisterCredentials,
    TaskRequestCreateDTO,
    ProjectCreateDTO
} from '../types/task';

// адрес бэкенда задаётся при сборке: REACT_APP_API_URL (см. frontend/.env.example)
const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:5001/api';

const api = axios.create({
    baseURL: API_URL,
    headers: { 'Content-Type': 'application/json' },
    timeout: 15000
});

api.interceptors.request.use((config) => {
    const token = localStorage.getItem('token');
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

api.interceptors.response.use(
    (response) => response,
    (error) => {
        const isLogin = error.config?.url?.includes('/auth/login');
        if (error.response?.status === 401 && !isLogin) {
            localStorage.removeItem('token');
            localStorage.removeItem('user');
        }
        return Promise.reject(error);
    }
);

export const authAPI = {
    login: (credentials: LoginCredentials) => api.post('/auth/login', credentials),
    register: (credentials: RegisterCredentials) => api.post('/auth/register', credentials),
    verify: () => api.get('/auth/verify')
};

export const projectsAPI = {
    getAll: () => api.get('/projects'),
    create: (data: ProjectCreateDTO) => api.post('/projects', data)
};

export const taskRequestsAPI = {
    create: (data: TaskRequestCreateDTO) => api.post('/task-requests', data),
    getPending: () => api.get('/task-requests/pending'),
    approve: (id: number, deadline?: string) => api.post(`/task-requests/${id}/approve`, { deadline }),
    reject: (id: number) => api.post(`/task-requests/${id}/reject`)
};

export const tasksAPI = {
    getAll: (params?: any) => api.get('/tasks', { params }),
    update: (id: number, updates: any) => api.patch(`/tasks/${id}`, updates),
    delete: (id: number) => api.delete(`/tasks/${id}`),
    getStats: () => api.get('/tasks/stats')
};

export default api;