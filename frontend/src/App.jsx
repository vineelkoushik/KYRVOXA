import { useCallback, useEffect, useState } from 'react'
import { NavLink, Routes, Route } from 'react-router-dom'
import {
  Activity, LayoutDashboard, Monitor, AlertTriangle, Settings,
  Plus, ArrowUpRight, Clock3, ShieldCheck, X, ChartNoAxesCombined
} from 'lucide-react'
import {
  ResponsiveContainer, ComposedChart, CartesianGrid, XAxis, YAxis,
  Tooltip, Area, Bar
} from 'recharts'
import { useAuth } from './context/useAuth'
import {
  getMonitors, createMonitor, getMonitorActivity
} from './services/monitor-service'
import { getIncidents } from './services/incident-service'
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
    <aside className={`sidebar ${isOpen ? 'mobile-open' : ''}`}>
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
  const [period, setPeriod] = useState('24h')
  const [activity, setActivity] = useState(null)
  const [activityLoading, setActivityLoading] = useState(true)
  const [activityError, setActivityError] = useState('')
  const [incidentCount, setIncidentCount] = useState(null)
  const [incidentError, setIncidentError] = useState('')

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
        if (active) {
          setError(err.response?.data?.detail || 'Unable to load monitors. Please try again.')
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    loadMonitors()
    return () => { active = false }
  }, [user?.workspace_id])

  useEffect(() => {
    let active = true

    async function loadActivity() {
      setActivityLoading(true)
      setActivityError('')

      try {
        const data = await getMonitorActivity(period)
        if (active) setActivity(data)
      } catch (err) {
        if (active) {
          setActivityError(err.response?.data?.detail || 'Unable to load monitoring activity.')
          setActivity(null)
        }
      } finally {
        if (active) setActivityLoading(false)
      }
    }

    loadActivity()
    return () => { active = false }
  }, [period, user?.workspace_id])

  useEffect(() => {
    let active = true

    async function loadIncidents() {
      setIncidentError('')

      try {
        const data = await getIncidents('open', 1, 0)
        if (active) setIncidentCount(data.total)
      } catch (err) {
        if (active) {
          setIncidentError(err.response?.data?.detail || 'Unable to load incidents.')
          setIncidentCount(null)
        }
      }
    }

    loadIncidents()
    return () => { active = false }
  }, [user?.workspace_id])

  const totalMonitors = monitors.length
  const operationalMonitors = monitors.filter(
    (monitor) => monitor.is_active && monitor.state === 'up'
  ).length

  const averageResponse = activity?.average_response_time_ms
  const formattedResponse = averageResponse == null
    ? '—'
    : `${Math.round(averageResponse)} ms`

  const periodOptions = [
    { value: '24h', label: '24 hours' },
    { value: '7d', label: '7 days' },
    { value: '30d', label: '30 days' }
  ]

  const chartHasData = activity?.total_checks > 0

  const chartData = (activity?.buckets || []).map((bucket) => ({
    ...bucket,
    average_response_time_ms: bucket.average_response_time_ms ?? null
  }))

  function monitorStatus(monitor) {
    if (!monitor.is_active) return 'paused'
    return monitor.state || 'unknown'
  }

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
        <MetricCard
          title="Total monitors"
          value={loading ? '...' : error ? '—' : totalMonitors}
          description="Registered monitors"
          icon={Monitor}
          color="blue"
        />
        <MetricCard
          title="Operational"
          value={loading ? '...' : error ? '—' : operationalMonitors}
          description="Currently up"
          icon={ShieldCheck}
          color="green"
        />
        <MetricCard
          title="Active incidents"
          value={incidentCount === null ? '—' : incidentCount}
          description={incidentError ? 'Unable to load incidents' : 'Currently open'}
          icon={AlertTriangle}
          color="orange"
        />
        <MetricCard
          title="Average response"
          value={activityLoading ? '...' : formattedResponse}
          description={activity?.response_time_samples ? `Based on ${activity.response_time_samples} checks` : 'No response samples in period'}
          icon={Clock3}
          color="purple"
        />
      </section>

      <section className="dashboard-grid">
        <div className="panel activity-panel">
          <div className="panel-heading activity-heading">
            <div>
              <h3>Monitoring activity</h3>
              <p>Response time and failed checks</p>
            </div>
            <div className="period-selector" aria-label="Activity period">
              {periodOptions.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  className={`period-button ${period === option.value ? 'active' : ''}`}
                  onClick={() => setPeriod(option.value)}
                  aria-pressed={period === option.value}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          {activityLoading ? (
            <div className="empty-chart"><span>Loading monitoring activity...</span></div>
          ) : activityError ? (
            <div className="empty-chart"><strong>Activity unavailable</strong><span>{activityError}</span></div>
          ) : !chartHasData ? (
            <div className="empty-chart">
              <div className="empty-chart-icon"><Activity size={27} /></div>
              <strong>No monitoring activity yet</strong>
              <span>Check results will appear here after your monitors run.</span>
            </div>
          ) : (
            <div className="activity-chart">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartData} margin={{ top: 12, right: 8, left: -18, bottom: 4 }}>
                  <CartesianGrid stroke="#253247" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: '#94a3b8', fontSize: 10 }}
                    axisLine={{ stroke: '#334155' }}
                    tickLine={false}
                    minTickGap={period === '24h' ? 18 : 12}
                  />
                  <YAxis
                    yAxisId="response"
                    tick={{ fill: '#94a3b8', fontSize: 10 }}
                    axisLine={false}
                    tickLine={false}
                    width={42}
                    tickFormatter={(value) => `${value}ms`}
                  />
                  <YAxis
                    yAxisId="failures"
                    orientation="right"
                    allowDecimals={false}
                    tick={{ fill: '#94a3b8', fontSize: 10 }}
                    axisLine={false}
                    tickLine={false}
                    width={28}
                  />
                  <Tooltip
                    contentStyle={{
                      background: '#111c2d',
                      border: '1px solid #334155',
                      borderRadius: '8px',
                      color: '#e2e8f0',
                      fontSize: '11px'
                    }}
                    labelStyle={{ color: '#cbd5e1', marginBottom: '5px' }}
                    formatter={(value, name) => [
                      name === 'Average response' ? `${Math.round(value)} ms` : value,
                      name
                    ]}
                  />
                  <Area
                    yAxisId="response"
                    type="monotone"
                    dataKey="average_response_time_ms"
                    name="Average response"
                    stroke="#67e8f9"
                    fill="#164e63"
                    fillOpacity={0.28}
                    connectNulls
                  />
                  <Bar
                    yAxisId="failures"
                    dataKey="failed_checks"
                    name="Failed checks"
                    fill="#f87171"
                    radius={[3, 3, 0, 0]}
                    maxBarSize={13}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}

          <div className="activity-legend">
            <span><i className="legend-response"></i> Average response (ms)</span>
            <span><i className="legend-failures"></i> Failed checks</span>
          </div>
        </div>

        <div className="panel health-panel">
          <div className="panel-heading">
            <div>
              <h3>Service health</h3>
              <p>Current monitor status</p>
            </div>
            <NavLink to="/monitors" className="text-button">
              View all <ArrowUpRight size={15} />
            </NavLink>
          </div>

          {loading ? (
            <div className="empty-health"><span>Loading service status...</span></div>
          ) : monitors.length === 0 ? (
            <div className="empty-health">
              <ShieldCheck size={31} />
              <strong>No monitor data yet</strong>
              <span>Add a monitor to start tracking service health.</span>
            </div>
          ) : (
            <>
              <div className="health-summary">
                <span>{operationalMonitors} of {totalMonitors} operational</span>
                <span>{totalMonitors - operationalMonitors} need attention</span>
              </div>
              <div className="health-list">
                {monitors.map((monitor) => {
                  const state = monitorStatus(monitor)
                  return (
                    <div className="health-row" key={monitor.id}>
                      <div className={`health-dot ${state}`}></div>
                      <div className="health-row-info">
                        <strong>{monitor.name}</strong>
                        <span>{monitor.url}</span>
                      </div>
                      <span className={`monitor-state ${state}`}>{state}</span>
                    </div>
                  )
                })}
              </div>
            </>
          )}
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
            {monitors.slice(0, 5).map((monitor) => {
              const state = monitorStatus(monitor)
              return (
                <div className="monitor-row" key={monitor.id}>
                  <div className="monitor-row-icon"><Monitor size={18} /></div>
                  <div className="monitor-row-info">
                    <strong>{monitor.name}</strong>
                    <span>{monitor.url}</span>
                  </div>
                  <span className={`monitor-state ${state}`}>{state}</span>
                </div>
              )
            })}
          </div>
        )}
      </section>

      {isAdmin && modalOpen && (
        <AddMonitorModal
          onClose={() => setModalOpen(false)}
          onCreated={refreshMonitors}
        />
      )}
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
