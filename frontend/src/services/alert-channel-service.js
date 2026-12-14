import api from './api'

export async function getAlertChannels() {
  const response = await api.get('/alert-channels')
  return response.data
}

export async function createAlertChannel(targetUrl) {
  const response = await api.post('/alert-channels', {
    channel_type: 'webhook',
    target_url: targetUrl
  })
  return response.data
}

export async function deleteAlertChannel(channelId) {
  await api.delete(`/alert-channels/${channelId}`)
}
