import axios from 'axios'

let accessToken = null
let refreshPromise = null

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL,
  headers: {
    'Content-Type': 'application/json'
  },
  timeout: 15000,
  withCredentials: true
})

export function setAccessToken(token) {
  accessToken = token
}

export function clearAccessToken() {
  accessToken = null
}

export function refreshAccessToken() {
  if (!refreshPromise) {
    refreshPromise = api.post(
      '/auth/refresh',
      {},
      { skipAuthRefresh: true }
    )
      .then((response) => {
        accessToken = response.data.access_token
        return accessToken
      })
      .finally(() => {
        refreshPromise = null
      })
  }

  return refreshPromise
}

api.interceptors.request.use((config) => {
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`
  } else {
    delete config.headers.Authorization
  }

  const workspaceId = localStorage.getItem('pulseboard_workspace_id')

  if (workspaceId) {
    config.headers['X-Workspace-ID'] = workspaceId
  } else {
    delete config.headers['X-Workspace-ID']
  }

  return config
})

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config

    if (
      error.response?.status !== 401 ||
      !originalRequest ||
      originalRequest._retry ||
      originalRequest.skipAuthRefresh ||
      originalRequest.url?.includes('/auth/login') ||
      originalRequest.url?.includes('/auth/signup') ||
      originalRequest.url?.includes('/auth/refresh') ||
      originalRequest.url?.includes('/auth/logout')
    ) {
      return Promise.reject(error)
    }

    originalRequest._retry = true

    try {
      const newToken = await refreshAccessToken()
      originalRequest.headers.Authorization = `Bearer ${newToken}`
      return api(originalRequest)
    } catch (refreshError) {
      accessToken = null
      window.dispatchEvent(new Event('pulseboard:session-expired'))
      return Promise.reject(refreshError)
    }
  }
)

export default api
