import api from './api'

export async function getWorkspacePlan() {
  const response = await api.get('/workspace/plan')
  return response.data
}
