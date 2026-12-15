import apiClient, { fetchCsrfCookie } from '@/api/axios';
import urls from '@/api/urls';

const list = (params = {}) => apiClient.get(urls.adminEmployees, { params });

const create = async (payload) => {
    await fetchCsrfCookie();
    return apiClient.post(urls.adminEmployees, payload);
};

const update = async (employeeId, payload) => {
    await fetchCsrfCookie();
    return apiClient.put(urls.adminEmployee(employeeId), payload);
};

export default { list, create, update };
