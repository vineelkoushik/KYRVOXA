import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Search, Bell, Menu, X, Settings, LogOut, AlertTriangle, Monitor } from 'lucide-react'
import { useAuth } from '../context/useAuth'
import { getMonitors } from '../services/monitor-service'
import { getIncidents } from '../services/incident-service'

const navigation = [
  { label: 'Overview', path: '/' },
  { label: 'Monitors', path: '/monitors' },
  { label: 'Analytics', path: '/analytics' },
  { label: 'Incidents', path: '/incidents' },
  { label: 'Settings', path: '/settings' }
]

export default function Topbar({ onMenuClick }) {
  const location = useLocation()
  const navigate = useNavigate()
  const { user, logout } = useAuth()
  const [panel, setPanel] = useState('')
  const [query, setQuery] = useState('')
  const [monitors, setMonitors] = useState([])
  const [incidents, setIncidents] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const currentPage = navigation.find((item) => item.path === location.pathname)?.label || 'Overview'
  const initials = (user?.email || 'U').charAt(0).toUpperCase()

  async function openPanel(name) {
    if (panel === name) {
      setPanel('')
      return
    }

    setPanel(name)
    setError('')
    setLoading(true)

    try {
      const [monitorData, incidentData] = await Promise.all([
        getMonitors(),
        getIncidents('', 10, 0)
      ])
      setMonitors(Array.isArray(monitorData) ? monitorData : monitorData.monitors || [])
      setIncidents(incidentData.incidents || [])
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to load this information.')
    } finally {
      setLoading(false)
    }
  }

  const normalizedQuery = query.trim().toLowerCase()
  const matchingMonitors = monitors.filter((item) =>
    `${item.name} ${item.url}`.toLowerCase().includes(normalizedQuery)
  )
  const matchingIncidents = incidents.filter((item) =>
    `${item.id} ${item.monitor_id} ${item.last_error || ''}`.toLowerCase().includes(normalizedQuery)
  )

  function openResult(path) {
    navigate(path)
    setPanel('')
    setQuery('')
  }

  function handleLogout() {
    logout()
    setPanel('')
    navigate('/login', { replace: true })
  }

  return (
    <header className="topbar">
      <div className="topbar-left">
        <button className="mobile-menu" aria-label="Open navigation" onClick={onMenuClick}>
          <Menu size={21} />
        </button>
        <div>
          <div className="breadcrumb">Workspace / <strong>{currentPage}</strong></div>
          <h1>{currentPage}</h1>
        </div>
      </div>

      <div className="topbar-actions">
        <button className={`icon-button ${panel === 'search' ? 'topbar-control-active' : ''}`} aria-label="Search" onClick={() => openPanel('search')}>
          <Search size={19} />
        </button>
        <button className={`icon-button notification-button ${panel === 'notifications' ? 'topbar-control-active' : ''}`} aria-label="Notifications" onClick={() => openPanel('notifications')}>
          <Bell size={19} />
          {incidents.some((item) => !item.resolved_at) && <span />}
        </button>
        <div className="topbar-divider" />
        <button className="topbar-user topbar-user-button" aria-label="Account menu" onClick={() => setPanel(panel === 'account' ? '' : 'account')}>
          {initials}
        </button>

        {panel === 'search' && (
          <div className="topbar-popover search-popover">
            <div className="topbar-popover-heading">
              <strong>Search PulseBoard</strong>
              <button className="topbar-close" aria-label="Close search" onClick={() => setPanel('')}><X size={17} /></button>
            </div>
            <input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search monitors or incidents..." />
            {loading && <p className="topbar-muted">Loading results...</p>}
            {error && <p className="topbar-error">{error}</p>}
            {!loading && !error && normalizedQuery && (
              <div className="topbar-results">
                <span className="topbar-section-label">MONITORS</span>
                {matchingMonitors.map((item) => (
                  <button key={`monitor-${item.id}`} onClick={() => openResult('/monitors')}>
                    <Monitor size={16} /><span><strong>{item.name}</strong><small>{item.url}</small></span>
                  </button>
                ))}
                <span className="topbar-section-label">INCIDENTS</span>
                {matchingIncidents.map((item) => (
                  <button key={`incident-${item.id}`} onClick={() => openResult('/incidents')}>
                    <AlertTriangle size={16} /><span><strong>Incident #{item.id}</strong><small>{item.last_error || `Monitor #${item.monitor_id}`}</small></span>
                  </button>
                ))}
                {matchingMonitors.length === 0 && matchingIncidents.length === 0 && <p className="topbar-muted">No matching monitors or incidents.</p>}
              </div>
            )}
            {!loading && !error && !normalizedQuery && <p className="topbar-muted">Type to search your monitors and incidents.</p>}
          </div>
        )}

        {panel === 'notifications' && (
          <div className="topbar-popover notification-popover">
            <div className="topbar-popover-heading">
              <strong>Recent incidents</strong>
              <button className="topbar-close" aria-label="Close notifications" onClick={() => setPanel('')}><X size={17} /></button>
            </div>
            {loading && <p className="topbar-muted">Loading incidents...</p>}
            {error && <p className="topbar-error">{error}</p>}
            {!loading && !error && incidents.length === 0 && <p className="topbar-muted">No incidents found. Your services are looking good.</p>}
            {!loading && !error && incidents.map((item) => (
              <button className="topbar-notification-item" key={item.id} onClick={() => openResult('/incidents')}>
                <span className={`topbar-notification-icon ${item.resolved_at ? 'resolved' : 'active'}`}><AlertTriangle size={16} /></span>
                <span><strong>Incident #{item.id} · {item.resolved_at ? 'Resolved' : 'Active'}</strong><small>{item.last_error || `Monitor #${item.monitor_id}`}</small></span>
              </button>
            ))}
            <button className="topbar-view-all" onClick={() => openResult('/incidents')}>View all incidents</button>
          </div>
        )}

        {panel === 'account' && (
          <div className="topbar-popover account-popover">
            <div className="account-menu-user">
              <div className="topbar-user account-menu-avatar">{initials}</div>
              <span><strong>{user?.email || 'Workspace User'}</strong><small>{user?.role || 'Member'} · {user?.workspace_name || 'My Workspace'}</small></span>
            </div>
            <button onClick={() => openResult('/settings')}><Settings size={17} /> Settings</button>
            <button onClick={handleLogout}><LogOut size={17} /> Logout</button>
          </div>
        )}
      </div>
    </header>
  )
}
