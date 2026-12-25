import axios from 'axios';
import { getToken } from '../utils/auth';

const api = axios.create({
    baseURL: import.meta.env.VITE_API_BASE_URL,
    // Duže od buđenja Render servisa (oko minutu), da spor start ne prijavimo kao grešku.
    timeout: 90000,
    headers: {
        'Content-Type': 'application/json',
    },
});

api.interceptors.request.use(
    (config) => {
        const token = getToken();
        if (token) {
            config.headers['Authorization'] = `Bearer ${token}`;
        }
        return config;
    }, 
    (error) => Promise.reject(error)
);

export default api;
