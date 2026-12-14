import { useEffect, useState } from 'react'
import { AlertTriangle, Clock3, CheckCircle2, RefreshCw, X, ChevronLeft, ChevronRight } from 'lucide-react'
import { getIncident, getIncidents } from '../services/incident-service'
import { getMonitors } from '../services/monitor-service'

const PAGE_SIZE = 20

function formatDate(value) {
  if (!value) return 'Not resolved'
  return new Date(value).toLocaleString()
}

function IncidentDetails({ incident, monitorName, onClose }) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="incident-modal" onClick={(event) => event.stopPropagation()}>
        <div className="modal-heading">
          <div>
            <h2>Incident #{incident.id}</h2>
            <p>Incident details and timeline</p>
          </div>
          <button className="modal-close" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>
        <div className="incident-detail-grid">
          <div><span>Monitor</span><strong>{monitorName || `Monitor #${incident.monitor_id}`}</strong></div>
          <div><span>Status</span><strong className={incident.resolved_at ? 'incident-resolved-text' : 'incident-open-text'}>{incident.resolved_at ? 'Resolved' : 'Open'}</strong></div>
          <div><span>Started at</span><strong>{formatDate(incident.started_at)}</strong></div>
          <div><span>Resolved at</span><strong>{formatDate(incident.resolved_at)}</strong></div>
        </div>
        <div className="incident-error-box">
          <span>Last recorded error</span>
          <p>{incident.last_error || 'No error message was recorded.'}</p>
        </div>
        <div className="modal-actions">
          <button className="secondary-button" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  )
}

export default function Incidents() {
  const [incidents, setIncidents] = useState([])
  const [monitors, setMonitors] = useState([])
  const [filter, setFilter] = useState('')
  const [offset, setOffset] = useState(0)
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedIncident, setSelectedIncident] = useState(null)
  const [detailsLoading, setDetailsLoading] = useState(false)

  useEffect(() => {
    let active = true

    async function loadIncidents() {
      try {
        const data = await getIncidents(filter, PAGE_SIZE, offset)
        if (active) {
          setIncidents(data.incidents)
          setTotal(data.total)
          setError('')
        }
      } catch (err) {
        if (active) {
          setError(err.response?.data?.detail || 'Unable to load incidents.')
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    loadIncidents()
    return () => { active = false }
  }, [filter, offset])

  useEffect(() => {
    let active = true

    async function loadMonitors() {
      try {
        const data = await getMonitors()
        if (active) setMonitors(data)
      } catch {
        if (active) setMonitors([])
      }
    }

    loadMonitors()
    return () => { active = false }
  }, [])

  const monitorName = (monitorId) => (
    monitors.find((monitor) => monitor.id === monitorId)?.name || `Monitor #${monitorId}`
  )

  async function openDetails(incidentId) {
    setDetailsLoading(true)
    try {
      const data = await getIncident(incidentId)
      setSelectedIncident(data)
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to load incident details.')
    } finally {
      setDetailsLoading(false)
    }
  }

  function changeFilter(nextFilter) {
    setLoading(true)
    setFilter(nextFilter)
    setOffset(0)
  }

  function changePage(nextOffset) {
    setLoading(true)
    setOffset(nextOffset)
  }

  const openCount = incidents.filter((incident) => !incident.resolved_at).length
  const resolvedCount = incidents.filter((incident) => incident.resolved_at).length
  const currentPage = Math.floor(offset / PAGE_SIZE) + 1
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <div className="incidents-page">
      <div className="incidents-heading">
        <div>
          <h2>Incident management</h2>
          <p>Track service disruptions and review their resolution history.</p>
        </div>
        <button className="secondary-button" onClick={() => changeFilter(filter)}>
          <RefreshCw size={16} /> Refresh
        </button>
      </div>

      <div className="incident-summary-grid">
        <div className="incident-summary-card">
          <div><span>Incidents on this page</span><AlertTriangle size={19} /></div>
          <strong>{loading ? '...' : total}</strong>
          <small>Total matching incidents</small>
        </div>
        <div className="incident-summary-card">
          <div><span>Open on this page</span><Clock3 size={19} /></div>
          <strong>{loading ? '...' : openCount}</strong>
          <small>Currently unresolved</small>
        </div>
        <div className="incident-summary-card">
          <div><span>Resolved on this page</span><CheckCircle2 size={19} /></div>
          <strong>{loading ? '...' : resolvedCount}</strong>
          <small>Successfully resolved</small>
        </div>
      </div>

      <section className="panel incidents-panel">
        <div className="incidents-toolbar">
          <div>
            <h3>Incident history</h3>
            <p>Review incidents recorded in your workspace.</p>
          </div>
          <div className="incident-filters">
            {[
              { label: 'All', value: '' },
              { label: 'Open', value: 'open' },
              { label: 'Resolved', value: 'resolved' }
            ].map((item) => (
              <button
                key={item.value || 'all'}
                className={filter === item.value ? 'incident-filter active' : 'incident-filter'}
                onClick={() => changeFilter(item.value)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {error && <div className="incident-error">{error}</div>}

        {loading ? (
          <div className="incident-empty">Loading incidents...</div>
        ) : incidents.length === 0 ? (
          <div className="incident-empty">
            <CheckCircle2 size={32} />
            <strong>No incidents found</strong>
            <span>{filter === 'open' ? 'There are no open incidents.' : filter === 'resolved' ? 'There are no resolved incidents.' : 'Your workspace has no recorded incidents.'}</span>
          </div>
        ) : (
          <div className="incident-table-wrap">
            <table className="incident-table">
              <thead>
                <tr>
                  <th>Incident</th>
                  <th>Monitor</th>
                  <th>Started</th>
                  <th>Resolved</th>
                  <th>Status</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {incidents.map((incident) => (
                  <tr key={incident.id}>
                    <td>#{incident.id}</td>
                    <td>{monitorName(incident.monitor_id)}</td>
                    <td>{formatDate(incident.started_at)}</td>
                    <td>{formatDate(incident.resolved_at)}</td>
                    <td>
                      <span className={`incident-status ${incident.resolved_at ? 'resolved' : 'open'}`}>
                        {incident.resolved_at ? 'Resolved' : 'Open'}
                      </span>
                    </td>
                    <td>
                      <button className="incident-view-button" onClick={() => openDetails(incident.id)}>
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="incident-pagination">
          <span>{total === 0 ? 'No results' : `Showing ${offset + 1}–${Math.min(offset + incidents.length, total)} of ${total}`}</span>
          <div>
            <button disabled={offset === 0 || loading} onClick={() => changePage(Math.max(0, offset - PAGE_SIZE))} aria-label="Previous page">
              <ChevronLeft size={17} />
            </button>
            <span>Page {currentPage} of {totalPages}</span>
            <button disabled={offset + PAGE_SIZE >= total || loading} onClick={() => changePage(offset + PAGE_SIZE)} aria-label="Next page">
              <ChevronRight size={17} />
            </button>
          </div>
        </div>
      </section>

      {detailsLoading && <div className="incident-loading-overlay">Loading incident details...</div>}
      {selectedIncident && (
        <IncidentDetails
          incident={selectedIncident}
          monitorName={monitorName(selectedIncident.monitor_id)}
          onClose={() => setSelectedIncident(null)}
        />
      )}
    </div>
  )
}
