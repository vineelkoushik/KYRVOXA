import { useEffect, useState } from 'react'
import { Activity, Clock3, X, RefreshCw } from 'lucide-react'
import { getMonitorHistory } from '../services/monitor-service'

function formatDate(value) {
  if (!value) return 'Not available'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Not available' : date.toLocaleString()
}

export default function MonitorHistory({ monitor, onClose }) {
  const [history, setHistory] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  async function loadHistory() {
    setLoading(true)
    setError('')

    try {
      const data = await getMonitorHistory(monitor.id, 20, 0)
      setHistory(data)
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to load monitor history.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true

    getMonitorHistory(monitor.id, 20, 0)
      .then((data) => {
        if (active) setHistory(data)
      })
      .catch((err) => {
        if (active) setError(err.response?.data?.detail || 'Unable to load monitor history.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [monitor.id])

  const results = history?.results || []
  const successful = results.filter((item) => item.is_success).length
  const failed = results.filter((item) => !item.is_success).length

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section className="monitor-modal history-modal" onClick={(event) => event.stopPropagation()}>
        <div className="modal-heading">
          <div>
            <h2>Monitor history</h2>
            <p>{monitor.name} · Latest 20 health checks</p>
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <div className="history-toolbar">
          <div>
            <span>Total checks</span>
            <strong>{history?.total ?? '...'}</strong>
          </div>
          <div>
            <span>Successful</span>
            <strong className="summary-up">{loading ? '...' : successful}</strong>
          </div>
          <div>
            <span>Failed</span>
            <strong className="summary-down">{loading ? '...' : failed}</strong>
          </div>
          <button className="secondary-button" onClick={loadHistory} disabled={loading}>
            <RefreshCw size={14} /> Refresh
          </button>
        </div>

        {error && <div className="form-error">{error}</div>}

        {loading ? (
          <div className="empty-table">Loading health-check history...</div>
        ) : results.length === 0 ? (
          <div className="empty-table">
            <Activity size={28} />
            <strong>No history available</strong>
            <span>Run a health check to create the first history record.</span>
          </div>
        ) : (
          <div className="history-list">
            {results.map((item) => (
              <div className="history-row" key={item.id}>
                <div className={`history-result-icon ${item.is_success ? 'success' : 'failure'}`}>
                  <Activity size={17} />
                </div>
                <div className="history-result-info">
                  <strong>{item.is_success ? 'Successful check' : 'Failed check'}</strong>
                  <span><Clock3 size={12} /> {formatDate(item.checked_at)}</span>
                  {item.error_message && <small>{item.error_message}</small>}
                </div>
                <div className="history-result-meta">
                  <span className={`monitor-state ${item.is_success ? 'up' : 'down'}`}>
                    {item.status_code ?? 'Error'}
                  </span>
                  <strong>{item.response_time_ms != null ? `${item.response_time_ms} ms` : 'N/A'}</strong>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="modal-actions">
          <button type="button" className="secondary-button" onClick={onClose}>Close</button>
        </div>
      </section>
    </div>
  )
}
