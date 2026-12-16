import { useCallback, useEffect, useState } from 'react'
import { Activity, Clock3, ExternalLink, Monitor, RefreshCw, Pencil, Trash2, X, History } from 'lucide-react'
import { checkMonitorNow, getMonitors, updateMonitor, deleteMonitor } from '../services/monitor-service'
import MonitorHistory from '../components/MonitorHistory'
import { useAuth } from '../context/useAuth'

function formatDate(value) {
  if (!value) return 'Not available'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Not available' : date.toLocaleString()
}

function EditMonitorModal({ monitor, onClose, onSaved }) {
  const [form, setForm] = useState({
    name: monitor.name,
    url: monitor.url,
    method: monitor.method,
    interval_seconds: monitor.interval_seconds,
    timeout_seconds: monitor.timeout_seconds,
    expected_status: monitor.expected_status,
    is_active: monitor.is_active,
    is_public: monitor.is_public
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  function handleChange(event) {
    const { name, value, type, checked } = event.target
    setForm((previous) => ({
      ...previous,
      [name]: type === 'checkbox' ? checked :
        ['interval_seconds', 'timeout_seconds', 'expected_status'].includes(name) ? Number(value) : value
    }))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      await updateMonitor(monitor.id, form)
      await onSaved()
      onClose()
    } catch (err) {
      const detail = err.response?.data?.detail
      setError(typeof detail === 'string' ? detail : 'Unable to update monitor.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="monitor-modal edit-monitor-modal" onClick={(event) => event.stopPropagation()}>
        <div className="modal-heading">
          <div><h2>Edit monitor</h2><p>Update the settings for {monitor.name}.</p></div>
          <button type="button" className="modal-close" onClick={onClose}><X size={20} /></button>
        </div>
        <form onSubmit={handleSubmit}>
          <label htmlFor="edit-monitor-name">Monitor name</label>
          <input id="edit-monitor-name" name="name" value={form.name} onChange={handleChange} minLength={2} maxLength={255} required />
          <label htmlFor="edit-monitor-url">Website URL</label>
          <input id="edit-monitor-url" name="url" type="url" value={form.url} onChange={handleChange} required />
          <label htmlFor="edit-monitor-method">HTTP method</label>
          <select id="edit-monitor-method" name="method" value={form.method} onChange={handleChange}>
            <option value="GET">GET</option><option value="HEAD">HEAD</option>
          </select>
          <label htmlFor="edit-monitor-interval">Interval (seconds)</label>
          <input id="edit-monitor-interval" name="interval_seconds" type="number" min="60" max="3600" value={form.interval_seconds} onChange={handleChange} required />
          <label htmlFor="edit-monitor-timeout">Timeout (seconds)</label>
          <input id="edit-monitor-timeout" name="timeout_seconds" type="number" min="1" max="30" value={form.timeout_seconds} onChange={handleChange} required />
          <label htmlFor="edit-monitor-status">Expected HTTP status</label>
          <input id="edit-monitor-status" name="expected_status" type="number" min="100" max="599" value={form.expected_status} onChange={handleChange} required />
          <div className="monitor-edit-toggles">
            <label><input name="is_active" type="checkbox" checked={form.is_active} onChange={handleChange} /> Active monitoring</label>
            <label><input name="is_public" type="checkbox" checked={form.is_public} onChange={handleChange} /> Public status page</label>
          </div>
          {error && <div className="form-error">{error}</div>}
          <div className="modal-actions">
            <button type="button" className="secondary-button" onClick={onClose}>Cancel</button>
            <button type="submit" className="primary-button" disabled={saving}>{saving ? 'Saving...' : 'Save changes'}</button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default function Monitors() {
  const { user } = useAuth()
  const isAdmin = user?.role === 'admin'
  const [monitors, setMonitors] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [checkingId, setCheckingId] = useState(null)
  const [editingMonitor, setEditingMonitor] = useState(null)
  const [historyMonitor, setHistoryMonitor] = useState(null)
  const [deletingId, setDeletingId] = useState(null)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const loadMonitors = useCallback(async (showRefresh = false) => {
    if (showRefresh) setRefreshing(true)
    setError('')
    try {
      setMonitors(await getMonitors())
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to load monitors.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    getMonitors()
      .then((data) => { if (active) setMonitors(data) })
      .catch((err) => { if (active) setError(err.response?.data?.detail || 'Unable to load monitors.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  async function handleCheckNow(id) {
    setCheckingId(id)
    setError('')
    setSuccess('')
    try {
      await checkMonitorNow(id)
      await loadMonitors(true)
      setSuccess('Manual health check requested successfully.')
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to trigger the health check.')
    } finally {
      setCheckingId(null)
    }
  }

  async function handleDelete(monitor) {
    if (!window.confirm(`Are you sure you want to delete "${monitor.name}"? This action cannot be undone.`)) return
    setDeletingId(monitor.id)
    setError('')
    setSuccess('')
    try {
      await deleteMonitor(monitor.id)
      await loadMonitors(true)
      setSuccess(`${monitor.name} was deleted successfully.`)
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to delete monitor.')
    } finally {
      setDeletingId(null)
    }
  }

  const operationalCount = monitors.filter((item) => item.state === 'up').length
  const downCount = monitors.filter((item) => item.state === 'down').length

  return (
    <div className="monitors-page">
      <div className="monitors-toolbar">
        <div><h2>Your monitors</h2><p>Manage and track the health of your services.</p></div>
        <button className="secondary-button" onClick={() => loadMonitors(true)} disabled={refreshing}>
          <RefreshCw size={16} className={refreshing ? 'spin-icon' : ''} />{refreshing ? 'Refreshing...' : 'Refresh'}
        </button>
      </div>
      <div className="monitor-summary-grid">
        <div className="monitor-summary-card"><span>Total monitors</span><strong>{loading ? '...' : monitors.length}</strong></div>
        <div className="monitor-summary-card"><span>Operational</span><strong className="summary-up">{loading ? '...' : operationalCount}</strong></div>
        <div className="monitor-summary-card"><span>Down</span><strong className="summary-down">{loading ? '...' : downCount}</strong></div>
      </div>
      {error && <div className="form-error monitor-message">{error}</div>}
      {success && <div className="monitor-success">{success}</div>}
      <section className="panel monitors-table-panel">
        <div className="panel-heading">
          <div><h3>All monitors</h3><p>Services registered in your workspace.</p></div>
          <span className="monitor-total-label">{monitors.length} total</span>
        </div>
        {loading ? <div className="empty-table">Loading monitors...</div> :
          monitors.length === 0 ? (
            <div className="empty-table"><Monitor size={28} /><strong>No monitors yet</strong><span>Add your first monitor from the Overview page.</span></div>
          ) : (
            <div className="monitors-table-list">
              {monitors.map((monitor) => (
                <div className="managed-monitor-row" key={monitor.id}>
                  <div className="monitor-row-icon"><Monitor size={19} /></div>
                  <div className="managed-monitor-info">
                    <strong>{monitor.name}</strong>
                    <a href={monitor.url} target="_blank" rel="noreferrer">{monitor.url} <ExternalLink size={12} /></a>
                    <div className="managed-monitor-meta">
                      <span>{monitor.method}</span>
                      <span><Clock3 size={12} /> Every {monitor.interval_seconds}s</span>
                      <span><Activity size={12} /> {monitor.is_active ? 'Active' : 'Paused'}</span>
                    </div>
                    <small>Next check: {formatDate(monitor.next_check_at)}</small>
                  </div>
                  <div className="managed-monitor-actions">
                    <span className={`monitor-state ${monitor.state || 'unknown'}`}>{monitor.state || 'unknown'}</span>
                    <div className="monitor-action-buttons">
                      {isAdmin && (
                        <button className="secondary-button check-now-button" onClick={() => handleCheckNow(monitor.id)} disabled={checkingId !== null || deletingId !== null || !monitor.is_active}>
                          <RefreshCw size={14} />{checkingId === monitor.id ? 'Checking...' : 'Check now'}
                        </button>
                      )}
                      <button className="secondary-button monitor-history-button" onClick={() => setHistoryMonitor(monitor)} disabled={checkingId !== null || deletingId !== null}>
                        <History size={14} /> History
                      </button>
                      {isAdmin && (
                        <>
                          <button className="secondary-button monitor-edit-button" onClick={() => setEditingMonitor(monitor)} disabled={checkingId !== null || deletingId !== null}>
                            <Pencil size={14} /> Edit
                          </button>
                          <button className="secondary-button monitor-delete-button" onClick={() => handleDelete(monitor)} disabled={checkingId !== null || deletingId !== null}>
                            <Trash2 size={14} />{deletingId === monitor.id ? 'Deleting...' : 'Delete'}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
      </section>
      {isAdmin && editingMonitor && <EditMonitorModal monitor={editingMonitor} onClose={() => setEditingMonitor(null)} onSaved={async () => { await loadMonitors(true); setSuccess('Monitor updated successfully.') }} />}
      {historyMonitor && <MonitorHistory monitor={historyMonitor} onClose={() => setHistoryMonitor(null)} />}
    </div>
  )
}
