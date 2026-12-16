import { useCallback, useEffect, useState } from 'react'
import { NavLink, Routes, Route } from 'react-router-dom'
import {
  Activity, LayoutDashboard, Monitor, AlertTriangle, Settings,
  Plus, ArrowUpRight, Clock3, ShieldCheck, X, ChartNoAxesCombined
} from 'lucide-react'
import { useAuth } from './context/useAuth'
import { getMonitors, createMonitor } from './services/monitor-service'
import { getMyWorkspaces } from './services/workspace-service'
import Login from './pages/Login'
import Signup from './pages/Signup'
import Monitors from './pages/Monitors'
import Analytics from './pages/Analytics'
import Incidents from './pages/Incidents'
import SettingsPage from './pages/Settings'
import ProtectedRoute from './components/ProtectedRoute'
import Topbar from './components/Topbar'
import './App.css'

const navigation = [
  { label: 'Overview', path: '/', icon: LayoutDashboard },
  { label: 'Monitors', path: '/monitors', icon: Monitor },
  { label: 'Analytics', path: '/analytics', icon: ChartNoAxesCombined },
  { label: 'Incidents', path: '/incidents', icon: AlertTriangle },
  { label: 'Settings', path: '/settings', icon: Settings }
]

function Sidebar({ isOpen, onClose }) {
  const { user, logout, switchWorkspace } = useAuth()
  const [workspaces, setWorkspaces] = useState([])
  const [workspaceMenuOpen, setWorkspaceMenuOpen] = useState(false)
  const [switchingWorkspaceId, setSwitchingWorkspaceId] = useState(null)
  const [workspaceError, setWorkspaceError] = useState('')

  useEffect(() => {
    let active = true

    getMyWorkspaces()
      .then((response) => {
        if (active) setWorkspaces(response)
      })
      .catch(() => {
        if (active) setWorkspaceError('Unable to load your workspaces.')
      })

    return () => {
      active = false
    }
  }, [])

  const handleWorkspaceSwitch = async (workspaceId) => {
    if (String(workspaceId) === String(user?.workspace_id)) {
      setWorkspaceMenuOpen(false)
      return
    }

    setSwitchingWorkspaceId(workspaceId)
    setWorkspaceError('')

    try {
      await switchWorkspace(workspaceId)
      setWorkspaceMenuOpen(false)
      onClose?.()
    } catch (error) {
      setWorkspaceError(
        error.response?.data?.detail || 'Unable to switch workspace.'
      )
    } finally {
      setSwitchingWorkspaceId(null)
    }
  }

  return (
    <aside className={`sidebar ${isOpen ? "mobile-open" : ""}`}>
      <div className="brand">
        <div className="brand-icon"><Activity size={22} /></div>
        <span>Pulse<span className="brand-light">Board</span></span>
      </div>
      <div className="workspace-label">WORKSPACE</div>
      <div className="workspace-switcher-wrap">
        <button
          type="button"
          className="workspace-switcher"
          onClick={() => setWorkspaceMenuOpen((open) => !open)}
          aria-expanded={workspaceMenuOpen}
          aria-haspopup="true"
        >
          <div className="workspace-avatar">
            {(user?.workspace_name || 'P').charAt(0).toUpperCase()}
          </div>
          <div className="workspace-info">
            <strong>{user?.workspace_name || 'My Workspace'}</strong>
            <span>{user?.role || 'Workspace member'}</span>
          </div>
          <span className="switcher-arrow">{workspaceMenuOpen ? '⌃' : '⌄'}</span>
        </button>

        {workspaceMenuOpen && (
          <div className="workspace-menu">
            <div className="workspace-menu-heading">Your workspaces</div>
            {workspaces.map((workspace) => {
              const isCurrent = String(workspace.workspace_id) === String(user?.workspace_id)

              return (
                <button
                  type="button"
                  key={workspace.workspace_id}
                  className={`workspace-option ${isCurrent ? 'active' : ''}`}
                  onClick={() => handleWorkspaceSwitch(workspace.workspace_id)}
                  disabled={switchingWorkspaceId !== null}
                >
                  <span className="workspace-option-info">
                    <strong>{workspace.workspace_name}</strong>
                    <small>{workspace.role}</small>
                  </span>
                  {switchingWorkspaceId === workspace.workspace_id
                    ? <span className="workspace-option-status">Switching...</span>
                    : isCurrent
                      ? <span className="workspace-option-status">Current</span>
                      : null}
                </button>
              )
            })}
            {workspaces.length === 0 && (
              <div className="workspace-menu-empty">No workspaces found.</div>
            )}
            {workspaceError && (
              <div className="workspace-menu-error">{workspaceError}</div>
            )}
          </div>
        )}
      </div>
      <div className="navigation-label">MENU</div>
      <nav className="navigation">
        {navigation.map((item) => {
          const Icon = item.icon
          return (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === '/'}
              className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
              onClick={onClose}
            >
              <Icon size={19} />
              <span>{item.label}</span>
              {item.label === 'Incidents' && <span className="nav-count">0</span>}
            </NavLink>
          )
        })}
      </nav>
      <div className="sidebar-bottom">
        <div className="sidebar-status">
          <div className="status-indicator"></div>
          <span>System operational</span>
        </div>
        <div className="user-profile">
          <div className="user-avatar">{(user?.email || 'U').charAt(0).toUpperCase()}</div>
          <div className="user-info">
            <strong>{user?.email || 'Workspace User'}</strong>
            <span>{user?.role || 'Member'}</span>
          </div>
          <button className="text-button" onClick={() => { logout(); onClose() }}>Logout</button>
        </div>
      </div>
    </aside>
  )
}

function MetricCard({ title, value, description, icon: Icon, color }) {
  return (
    <div className="metric-card">
      <div className="metric-top">
        <span>{title}</span>
        <div className={`metric-icon ${color}`}><Icon size={19} /></div>
      </div>
      <div className="metric-value">{value}</div>
      <div className="metric-description">{description}</div>
    </div>
  )
}

function AddMonitorModal({ onClose, onCreated }) {
  const [name, setName] = useState('')
  const [url, setUrl] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setSubmitting(true)

    try {
      await createMonitor({
        name: name.trim(),
        url: url.trim(),
        method: 'GET',
        interval_seconds: 60,
        timeout_seconds: 10,
        expected_status: 200,
        is_public: false
      })
      await onCreated()
      onClose()
    } catch (err) {
      const detail = err.response?.data?.detail
      setError(typeof detail === 'string' ? detail : 'Unable to create monitor. Please check your details and try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="monitor-modal" onClick={(event) => event.stopPropagation()}>
        <div className="modal-heading">
          <div>
            <h2>Add monitor</h2>
            <p>Connect a website or service to PulseBoard.</p>
          </div>
          <button className="modal-close" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>
        <form onSubmit={handleSubmit}>
          <label htmlFor="monitor-name">Monitor name</label>
          <input
            id="monitor-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="e.g. My Website"
            minLength={2}
            maxLength={255}
            required
          />
          <label htmlFor="monitor-url">Website URL</label>
          <input
            id="monitor-url"
            type="url"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            placeholder="https://example.com"
            required
          />
          <div className="monitor-defaults">
            <span>Method: GET</span>
            <span>Interval: 60 seconds</span>
            <span>Timeout: 10 seconds</span>
          </div>
          {error && <div className="form-error">{error}</div>}
          <div className="modal-actions">
            <button type="button" className="secondary-button" onClick={onClose}>Cancel</button>
            <button type="submit" className="primary-button" disabled={submitting}>
              {submitting ? 'Creating...' : 'Create monitor'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

function Dashboard() {
  const { user } = useAuth()
  const isAdmin = user?.role === 'admin'
  const [monitors, setMonitors] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [modalOpen, setModalOpen] = useState(false)

  const refreshMonitors = useCallback(async () => {
    const data = await getMonitors()
    setMonitors(data)
    setError('')
  }, [])

  useEffect(() => {
    let active = true

    async function loadMonitors() {
      try {
        const data = await getMonitors()
        if (active) {
          setMonitors(data)
          setError('')
        }
      } catch (err) {
        if (active) setError(err.response?.data?.detail || 'Unable to load monitors. Please try again.')
      } finally {
        if (active) setLoading(false)
      }
    }

    loadMonitors()
    return () => { active = false }
  }, [])

  const totalMonitors = monitors.length
  const operationalMonitors = monitors.filter((monitor) => monitor.state === 'up').length

  return (
    <>
      <div className="welcome-section">
        <div>
          <h2>Welcome to PulseBoard</h2>
          <p>Monitor your services and track their health in one place.</p>
        </div>
        {isAdmin && (
          <button className="primary-button" onClick={() => setModalOpen(true)}>
            <Plus size={18} /> Add monitor
          </button>
        )}
      </div>
      {error && <div className="panel"><strong>Monitor loading failed</strong><p>{error}</p></div>}
      <section className="metrics-grid">
        <MetricCard title="Total monitors" value={loading ? '...' : error ? '—' : totalMonitors} description="Registered monitors" icon={Monitor} color="blue" />
        <MetricCard title="Operational" value={loading ? '...' : error ? '—' : operationalMonitors} description="Currently up" icon={ShieldCheck} color="green" />
        <MetricCard title="Active incidents" value="—" description="Incident integration pending" icon={AlertTriangle} color="orange" />
        <MetricCard title="Average response" value="—" description="Analytics integration pending" icon={Clock3} color="purple" />
      </section>
      <section className="dashboard-grid">
        <div className="panel activity-panel">
          <div className="panel-heading">
            <div><h3>Monitoring activity</h3><p>Response time and service performance</p></div>
            <button className="period-button" disabled>Last 24 hours</button>
          </div>
          <div className="empty-chart">
            <div className="empty-chart-icon"><Activity size={27} /></div>
            <strong>Analytics will appear here</strong>
            <span>Connect your monitors to see performance data.</span>
          </div>
        </div>
        <div className="panel health-panel">
          <div className="panel-heading">
            <div><h3>Service health</h3><p>Current monitor status</p></div>
            <button className="text-button" disabled>View all <ArrowUpRight size={15} /></button>
          </div>
          <div className="empty-health">
            <ShieldCheck size={31} />
            <strong>{monitors.length ? `${operationalMonitors} services up` : 'No monitor data yet'}</strong>
            <span>{monitors.length ? 'Current monitor status from your workspace.' : 'Your monitor status will appear here after adding a monitor.'}</span>
          </div>
        </div>
      </section>
      <section className="panel monitors-panel">
        <div className="panel-heading">
          <div><h3>Recent monitors</h3><p>Latest monitored services</p></div>
          <NavLink to="/monitors" className="text-button">View monitors <ArrowUpRight size={15} /></NavLink>
        </div>
        {loading ? (
          <div className="empty-table">Loading monitors...</div>
        ) : monitors.length === 0 ? (
          <div className="empty-table">
            <Monitor size={25} />
            <strong>No monitors displayed</strong>
            <span>Add a monitor to start tracking your services.</span>
          </div>
        ) : (
          <div className="monitor-list">
            {monitors.slice(0, 5).map((monitor) => (
              <div className="monitor-row" key={monitor.id}>
                <div className="monitor-row-icon"><Monitor size={18} /></div>
                <div className="monitor-row-info">
                  <strong>{monitor.name}</strong>
                  <span>{monitor.url}</span>
                </div>
                <span className={`monitor-state ${monitor.state}`}>{monitor.state}</span>
              </div>
            ))}
          </div>
        )}
      </section>
      {isAdmin && modalOpen && <AddMonitorModal onClose={() => setModalOpen(false)} onCreated={refreshMonitors} />}
    </>
  )
}

function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const { user } = useAuth()

  return (
    <div className="app-layout">
      {mobileOpen && <button className="sidebar-overlay" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
      <Sidebar isOpen={mobileOpen} onClose={() => setMobileOpen(false)} />
      <main className="main-area">
        <Topbar onMenuClick={() => setMobileOpen((open) => !open)} />
        <div className="page-content">
          <Routes key={user?.workspace_id}>
            <Route path="/" element={<Dashboard />} />
            <Route path="/monitors" element={<Monitors />} />
            <Route path="/analytics" element={<Analytics />} />
            <Route path="/incidents" element={<Incidents />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Routes>
        </div>
      </main>
    </div>
  )
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/signup" element={<Signup />} />
      <Route element={<ProtectedRoute />}>
        <Route path="/*" element={<AppLayout />} />
      </Route>
    </Routes>
  )
}
