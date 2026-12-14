import axios from 'axios'
const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL,
  headers: {
    'Content-Type': 'application/json'
  },
  timeout: 15000
})
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('pulseboard_token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  const workspaceId = localStorage.getItem('pulseboard_workspace_id')
  if (workspaceId) {
    config.headers['X-Workspace-ID'] = workspaceId
  }
  return config
})
export default api
