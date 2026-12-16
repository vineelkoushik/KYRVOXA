import api from './api'

export async function getMonitors() {
  const response = await api.get('/monitors')
  return response.data
}

export async function createMonitor(monitorData) {
  const response = await api.post('/monitors', monitorData)
  return response.data
}

export async function updateMonitor(monitorId, monitorData) {
  const response = await api.patch(`/monitors/${monitorId}`, monitorData)
  return response.data
}

export async function deleteMonitor(monitorId) {
  await api.delete(`/monitors/${monitorId}`)
}

export async function checkMonitorNow(monitorId) {
  const response = await api.post(`/monitors/${monitorId}/check-now`)
  return response.data
}

export async function getMonitorHistory(monitorId, limit = 20, offset = 0) {
  const response = await api.get(`/monitors/${monitorId}/history`, {
    params: { limit, offset }
  })
  return response.data
}

export async function getMonitorUptime(monitorId) {
  const response = await api.get(`/monitors/${monitorId}/analytics/uptime`)
  return response.data
}

export async function getMonitorResponseTime(monitorId) {
  const response = await api.get(`/monitors/${monitorId}/analytics/response-time`)
  return response.data
}

export async function getMonitorActivity(period = '24h') {
  const response = await api.get('/dashboard/activity', {
    params: { period }
  })
  return response.data
}
