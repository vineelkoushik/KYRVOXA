import { useEffect, useState } from 'react'
import {
  Activity, CheckCircle2, Clock3, AlertTriangle, RefreshCw,
  TrendingUp, Gauge
} from 'lucide-react'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, PieChart, Pie, Cell, Legend
} from 'recharts'
import {
  getMonitors, getMonitorUptime, getMonitorResponseTime
} from '../services/monitor-service'

function StatCard({ title, value, description, icon: Icon, color }) {
  return (
    <div className="analytics-stat-card">
      <div className="analytics-stat-top">
        <span>{title}</span>
        <div className={`analytics-stat-icon ${color}`}><Icon size={19} /></div>
      </div>
      <strong>{value}</strong>
      <small>{description}</small>
    </div>
  )
}

export default function Analytics() {
  const [monitors, setMonitors] = useState([])
  const [selectedId, setSelectedId] = useState('')
  const [uptime, setUptime] = useState(null)
  const [responseTime, setResponseTime] = useState(null)
  const [loadingMonitors, setLoadingMonitors] = useState(true)
  const [loadingAnalytics, setLoadingAnalytics] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true

    async function loadMonitors() {
      try {
        const data = await getMonitors()
        if (!active) return
        setMonitors(data)
        if (data.length) setSelectedId(String(data[0].id))
      } catch (err) {
        if (active) setError(err.response?.data?.detail || 'Unable to load monitors.')
      } finally {
        if (active) setLoadingMonitors(false)
      }
    }

    loadMonitors()
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!selectedId) return

    let active = true

    async function loadAnalytics() {
      setLoadingAnalytics(true)
      setError('')

      try {
        const [uptimeData, responseTimeData] = await Promise.all([
          getMonitorUptime(selectedId),
          getMonitorResponseTime(selectedId)
        ])
        if (active) {
          setUptime(uptimeData)
          setResponseTime(responseTimeData)
        }
      } catch (err) {
        if (active) setError(err.response?.data?.detail || 'Unable to load analytics.')
      } finally {
        if (active) setLoadingAnalytics(false)
      }
    }

    loadAnalytics()
    return () => { active = false }
  }, [selectedId])

  const selectedMonitor = monitors.find((item) => String(item.id) === selectedId)
  const uptimeChartData = uptime ? [
    { name: 'Successful', value: uptime.successful_checks },
    { name: 'Failed', value: uptime.failed_checks }
  ] : []
  const responseChartData = responseTime ? [
    { name: 'Minimum', milliseconds: responseTime.min_response_time_ms },
    { name: 'Average', milliseconds: responseTime.average_response_time_ms },
    { name: 'Maximum', milliseconds: responseTime.max_response_time_ms }
  ].filter((item) => item.milliseconds !== null) : []

  return (
    <div className="analytics-page">
      <div className="analytics-toolbar">
        <div>
          <h2>Monitor analytics</h2>
          <p>Review uptime and response-time performance for your services.</p>
        </div>
        <div className="analytics-selector">
          <label htmlFor="analytics-monitor">Select monitor</label>
          <select
            id="analytics-monitor"
            value={selectedId}
            onChange={(event) => setSelectedId(event.target.value)}
            disabled={loadingMonitors || monitors.length === 0}
          >
            {monitors.map((monitor) => (
              <option key={monitor.id} value={monitor.id}>{monitor.name}</option>
            ))}
          </select>
        </div>
      </div>

      {error && <div className="form-error monitor-message">{error}</div>}

      {loadingMonitors ? (
        <div className="panel empty-table">Loading monitors...</div>
      ) : monitors.length === 0 ? (
        <div className="panel analytics-empty">
          <Activity size={32} />
          <strong>No monitors available</strong>
          <span>Create a monitor before viewing analytics.</span>
        </div>
      ) : (
        <>
          <div className="analytics-selected">
            <span>Showing analytics for</span>
            <strong>{selectedMonitor?.name || 'Selected monitor'}</strong>
            <span className={`monitor-state ${selectedMonitor?.state || 'unknown'}`}>
              {selectedMonitor?.state || 'unknown'}
            </span>
          </div>

          {loadingAnalytics ? (
            <div className="panel empty-table"><RefreshCw size={18} className="spin-icon" /> Loading analytics...</div>
          ) : uptime && responseTime ? (
            <>
              <section className="analytics-stat-grid">
                <StatCard title="Uptime" value={uptime.uptime_percentage == null ? 'N/A' : `${uptime.uptime_percentage.toFixed(2)}%`} description="Based on recorded health checks" icon={TrendingUp} color="green" />
                <StatCard title="Total checks" value={uptime.total_checks} description="Recorded health checks" icon={Activity} color="blue" />
                <StatCard title="Successful checks" value={uptime.successful_checks} description="Checks completed successfully" icon={CheckCircle2} color="green" />
                <StatCard title="Failed checks" value={uptime.failed_checks} description="Checks that failed" icon={AlertTriangle} color="orange" />
              </section>

              <section className="analytics-chart-grid">
                <div className="panel analytics-chart-panel">
                  <div className="panel-heading">
                    <div><h3>Uptime distribution</h3><p>Successful and failed checks</p></div>
                  </div>
                  {uptime.total_checks === 0 ? (
                    <div className="analytics-chart-empty">No health-check records yet.</div>
                  ) : (
                    <div className="analytics-chart">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie data={uptimeChartData} dataKey="value" nameKey="name" cx="50%" cy="48%" outerRadius={105} label>
                            <Cell fill="#34d399" />
                            <Cell fill="#f87171" />
                          </Pie>
                          <Tooltip />
                          <Legend />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>

                <div className="panel analytics-chart-panel">
                  <div className="panel-heading">
                    <div><h3>Response-time statistics</h3><p>Measured in milliseconds</p></div>
                  </div>
                  {responseTime.response_time_samples === 0 ? (
                    <div className="analytics-chart-empty">No response-time samples yet.</div>
                  ) : (
                    <div className="analytics-chart">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={responseChartData} margin={{ top: 15, right: 15, left: 0, bottom: 5 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                          <XAxis dataKey="name" stroke="#94a3b8" />
                          <YAxis stroke="#94a3b8" />
                          <Tooltip />
                          <Bar dataKey="milliseconds" name="Response time (ms)" fill="#67e8f9" radius={[5, 5, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                  <div className="analytics-sample-count">
                    <Gauge size={15} /> {responseTime.response_time_samples} response-time samples
                  </div>
                </div>
              </section>

              <section className="analytics-stat-grid analytics-response-stats">
                <StatCard title="Average response" value={responseTime.average_response_time_ms == null ? 'N/A' : `${responseTime.average_response_time_ms.toFixed(2)} ms`} description="Average measured response" icon={Activity} color="blue" />
                <StatCard title="Fastest response" value={responseTime.min_response_time_ms == null ? 'N/A' : `${responseTime.min_response_time_ms} ms`} description="Minimum measured response" icon={Clock3} color="green" />
                <StatCard title="Slowest response" value={responseTime.max_response_time_ms == null ? 'N/A' : `${responseTime.max_response_time_ms} ms`} description="Maximum measured response" icon={Clock3} color="orange" />
                <StatCard title="Response samples" value={responseTime.response_time_samples} description="Checks with response-time data" icon={Gauge} color="purple" />
              </section>
            </>
          ) : !loadingAnalytics && error ? (
            <div className="panel analytics-empty">
              <Activity size={30} />
              <strong>Analytics unavailable</strong>
              <span>Check the error above and try again.</span>
            </div>
          ) : null}
        </>
      )}
    </div>
  )
}
