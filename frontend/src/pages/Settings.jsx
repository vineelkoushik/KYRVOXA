import { useCallback, useEffect, useState } from 'react'
import {
  Building2,
  ShieldCheck,
  Webhook,
  Plus,
  Trash2,
  RefreshCw,
  Crown,
  AlertCircle,
  CheckCircle2
} from 'lucide-react'
import { useAuth } from '../context/useAuth'
import {
  getAlertChannels,
  createAlertChannel,
  deleteAlertChannel
} from '../services/alert-channel-service'

export default function Settings() {
  const { user } = useAuth()
  const [channels, setChannels] = useState([])
  const [targetUrl, setTargetUrl] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [deletingId, setDeletingId] = useState(null)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const isAdmin = user?.role === 'admin'

  const loadChannels = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await getAlertChannels()
      setChannels(response.channels || [])
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to load alert channels.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true

    getAlertChannels()
      .then((response) => {
        if (active) setChannels(response.channels || [])
      })
      .catch((err) => {
        if (active) {
          setError(err.response?.data?.detail || 'Unable to load alert channels.')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  const handleCreate = async (event) => {
    event.preventDefault()
    setError('')
    setSuccess('')

    const trimmedUrl = targetUrl.trim()

    try {
      const parsedUrl = new URL(trimmedUrl)
      if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
        throw new Error('Enter a valid HTTP or HTTPS URL.')
      }
    } catch {
      setError('Please enter a valid webhook URL.')
      return
    }

    setSaving(true)
    try {
      await createAlertChannel(trimmedUrl)
      setTargetUrl('')
      setSuccess('Webhook alert channel created successfully.')
      await loadChannels()
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to create webhook.')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (channelId) => {
    if (!window.confirm('Are you sure you want to delete this webhook?')) {
      return
    }

    setError('')
    setSuccess('')
    setDeletingId(channelId)

    try {
      await deleteAlertChannel(channelId)
      setChannels((current) => current.filter((channel) => channel.id !== channelId))
      setSuccess('Webhook deleted successfully.')
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to delete webhook.')
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <div className="page-content settings-page">
      <div className="page-heading">
        <div>
          <h1>Settings</h1>
          <p>Manage your workspace and alert notification channels.</p>
        </div>
      </div>

      {error && (
        <div className="settings-message settings-error">
          <AlertCircle size={17} />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="settings-message settings-success">
          <CheckCircle2 size={17} />
          <span>{success}</span>
        </div>
      )}

      <section className="settings-section">
        <div className="settings-section-heading">
          <Building2 size={19} />
          <div>
            <h2>Workspace information</h2>
            <p>Your current workspace and account details.</p>
          </div>
        </div>

        <div className="settings-info-grid">
          <div className="settings-info-item">
            <span>Workspace name</span>
            <strong>{user?.workspace_name || '—'}</strong>
          </div>
          <div className="settings-info-item">
            <span>Workspace ID</span>
            <strong>{user?.workspace_id ?? '—'}</strong>
          </div>
          <div className="settings-info-item">
            <span>Email address</span>
            <strong>{user?.email || '—'}</strong>
          </div>
          <div className="settings-info-item">
            <span>Workspace role</span>
            <strong className="settings-role">{user?.role || '—'}</strong>
          </div>
        </div>
      </section>

      <section className="settings-section">
        <div className="settings-section-heading">
          <Crown size={19} />
          <div>
            <h2>Subscription plan</h2>
            <p>Your workspace plan and monitor allowance.</p>
          </div>
        </div>

        <div className="settings-plan-card">
          <div>
            <span className="settings-plan-label">CURRENT PLAN</span>
            <h3>Not available</h3>
            <p>The current API does not provide subscription plan details.</p>
          </div>
          <span className="settings-plan-badge">UNAVAILABLE</span>
        </div>
      </section>

      <section className="settings-section">
        <div className="settings-section-heading">
          <Webhook size={19} />
          <div>
            <h2>Webhook alert channels</h2>
            <p>Configure endpoints to receive workspace alerts.</p>
          </div>
          <button
            type="button"
            className="settings-refresh-button"
            onClick={loadChannels}
            disabled={loading}
            aria-label="Refresh alert channels"
          >
            <RefreshCw size={16} />
            Refresh
          </button>
        </div>

        {isAdmin && (
          <form className="settings-webhook-form" onSubmit={handleCreate}>
            <label htmlFor="webhook-url">Webhook URL</label>
            <div className="settings-webhook-input-row">
              <input
                id="webhook-url"
                type="url"
                placeholder="https://example.com/webhook"
                value={targetUrl}
                onChange={(event) => setTargetUrl(event.target.value)}
                required
              />
              <button type="submit" disabled={saving || !targetUrl.trim()}>
                <Plus size={17} />
                {saving ? 'Adding...' : 'Add webhook'}
              </button>
            </div>
            <p>Only HTTP and HTTPS webhook URLs are accepted. The server performs additional security validation.</p>
          </form>
        )}

        {loading ? (
          <div className="settings-empty-state">Loading alert channels...</div>
        ) : channels.length === 0 ? (
          <div className="settings-empty-state">
            <Webhook size={25} />
            <strong>No webhook channels configured</strong>
            <span>Add a webhook URL to start configuring alert notifications.</span>
          </div>
        ) : (
          <div className="settings-channel-list">
            {channels.map((channel) => (
              <div className="settings-channel-item" key={channel.id}>
                <div className="settings-channel-icon">
                  <Webhook size={19} />
                </div>
                <div className="settings-channel-details">
                  <strong>{channel.channel_type.toUpperCase()} webhook</strong>
                  <span>Channel ID: {channel.id}</span>
                  <span>Created: {new Date(channel.created_at).toLocaleString()}</span>
                </div>
                {isAdmin && (
                  <button
                    type="button"
                    className="settings-delete-button"
                    onClick={() => handleDelete(channel.id)}
                    disabled={deletingId === channel.id}
                    aria-label={`Delete webhook ${channel.id}`}
                  >
                    <Trash2 size={17} />
                    {deletingId === channel.id ? 'Deleting...' : 'Delete'}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {!isAdmin && (
        <div className="settings-readonly-note">
          <ShieldCheck size={18} />
          Only workspace administrators can add or delete webhook channels.
        </div>
      )}
    </div>
  )
}
