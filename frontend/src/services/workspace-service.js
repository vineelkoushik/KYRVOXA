import api from './api'

export async function getWorkspacePlan() {
  const response = await api.get('/workspace/plan')
  return response.data
}

export async function getWorkspaceMembers() {
  const response = await api.get('/workspace/members')
  return response.data
}

export async function addWorkspaceMember(email) {
  const response = await api.post('/workspace/members', { email })
  return response.data
}

export async function getMyWorkspaces() {
  const response = await api.get('/workspace/mine')
  return response.data
}

export async function removeWorkspaceMember(userId) {
  const response = await api.delete(`/workspace/members/${userId}`)
  return response.data
}
