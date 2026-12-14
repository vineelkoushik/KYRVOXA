import api from './api'

export async function getIncidents(status = '', limit = 20, offset = 0) {
  const response = await api.get('/incidents', {
    params: {
      ...(status ? { status } : {}),
      limit,
      offset
    }
  })
  return response.data
}

export async function getIncident(incidentId) {
  const response = await api.get(`/incidents/${incidentId}`)
  return response.data
}
