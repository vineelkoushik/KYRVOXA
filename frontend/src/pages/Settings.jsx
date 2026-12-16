import { useCallback, useEffect, useState } from 'react'
import {
  Building2, ShieldCheck, Webhook, Plus, Trash2,
  RefreshCw, Crown, AlertCircle, CheckCircle2, Users
} from 'lucide-react'
import { useAuth } from '../context/useAuth'
import { getAlertChannels, createAlertChannel, deleteAlertChannel } from '../services/alert-channel-service'
import {
  getWorkspacePlan,
  getWorkspaceMembers,
  addWorkspaceMember,
  removeWorkspaceMember
} from '../services/workspace-service'

export default function Settings() {
  const { user } = useAuth()
  const [channels, setChannels] = useState([])
  const [members, setMembers] = useState([])
  const [plan, setPlan] = useState(null)
  const [targetUrl, setTargetUrl] = useState('')
  const [memberEmail, setMemberEmail] = useState('')
  const [loading, setLoading] = useState(true)
  const [membersLoading, setMembersLoading] = useState(true)
  const [planLoading, setPlanLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [addingMember, setAddingMember] = useState(false)
  const [removingMemberId, setRemovingMemberId] = useState(null)
  const [deletingId, setDeletingId] = useState(null)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const isAdmin = user?.role === 'admin'

  const loadChannels = useCallback(async () => {
    setLoading(true)
    try {
      const response = await getAlertChannels()
      setChannels(response.channels || [])
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to load alert channels.')
    } finally {
      setLoading(false)
    }
  }, [])

  const loadPlan = useCallback(async () => {
    setPlanLoading(true)
    try {
      setPlan(await getWorkspacePlan())
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to load subscription plan.')
    } finally {
      setPlanLoading(false)
    }
  }, [])

  const loadMembers = useCallback(async () => {
    setMembersLoading(true)
    try {
      const response = await getWorkspaceMembers()
      setMembers(response)
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to load workspace members.')
    } finally {
      setMembersLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true

    getAlertChannels()
      .then((response) => {
        if (active) setChannels(response.channels || [])
      })
      .catch((err) => {
        if (active) setError(err.response?.data?.detail || 'Unable to load alert channels.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    getWorkspacePlan()
      .then((response) => {
        if (active) setPlan(response)
      })
      .catch((err) => {
        if (active) setError(err.response?.data?.detail || 'Unable to load subscription plan.')
      })
      .finally(() => {
        if (active) setPlanLoading(false)
      })

    getWorkspaceMembers()
      .then((response) => {
        if (active) setMembers(response)
      })
      .catch((err) => {
        if (active) setError(err.response?.data?.detail || 'Unable to load workspace members.')
      })
      .finally(() => {
        if (active) setMembersLoading(false)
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
      if (!['http:', 'https:'].includes(parsedUrl.protocol)) throw new Error()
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

  const handleAddMember = async (event) => {
    event.preventDefault()
    setError('')
    setSuccess('')
    const email = memberEmail.trim()
    if (!email) return

    setAddingMember(true)
    try {
      const addedMember = await addWorkspaceMember(email)
      setMemberEmail('')
      setSuccess(`${addedMember.email} was added to this workspace.`)
      await loadMembers()
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to add workspace member.')
    } finally {
      setAddingMember(false)
    }
  }

  const handleRemoveMember = async (member) => {
    if (!isAdmin || member.role !== 'member') return

    const confirmed = window.confirm(
      `Remove ${member.email} from this workspace? Their PulseBoard account and memberships in other workspaces will remain unchanged.`
    )
    if (!confirmed) return

    setError('')
    setSuccess('')
    setRemovingMemberId(member.user_id)

    try {
      await removeWorkspaceMember(member.user_id)
      setMembers((current) =>
        current.filter((item) => item.user_id !== member.user_id)
      )
      setSuccess(`${member.email} was removed from this workspace.`)
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to remove workspace member.')
    } finally {
      setRemovingMemberId(null)
    }
  }

  const handleDelete = async (channelId) => {
    if (!window.confirm('Are you sure you want to delete this webhook?')) return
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

  const usage = plan ? Math.min(100, (plan.monitor_count / plan.max_monitors) * 100) : 0

  return (
    <div className="page-content settings-page">
      <div className="page-heading">
        <div>
          <h1>Settings</h1>
          <p>Manage your workspace, team, subscription and alert notification channels.</p>
        </div>
      </div>

      {error && <div className="settings-message settings-error"><AlertCircle size={17} /><span>{error}</span></div>}
      {success && <div className="settings-message settings-success"><CheckCircle2 size={17} /><span>{success}</span></div>}

      <section className="settings-section">
        <div className="settings-section-heading">
          <Building2 size={19} />
          <div><h2>Workspace information</h2><p>Your current workspace and account details.</p></div>
        </div>
        <div className="settings-info-grid">
          <div className="settings-info-item"><span>Workspace name</span><strong>{user?.workspace_name || '—'}</strong></div>
          <div className="settings-info-item"><span>Workspace ID</span><strong>{user?.workspace_id ?? '—'}</strong></div>
          <div className="settings-info-item"><span>Email address</span><strong>{user?.email || '—'}</strong></div>
          <div className="settings-info-item"><span>Workspace role</span><strong className="settings-role">{user?.role || '—'}</strong></div>
        </div>
      </section>

      <section className="settings-section">
        <div className="settings-section-heading">
          <Users size={19} />
          <div><h2>Team members</h2><p>People who have access to this workspace.</p></div>
          <button type="button" className="settings-refresh-button" onClick={loadMembers} disabled={membersLoading} aria-label="Refresh team members">
            <RefreshCw size={16} /> Refresh
          </button>
        </div>

        {isAdmin && (
          <form className="settings-webhook-form" onSubmit={handleAddMember}>
            <label htmlFor="member-email">Add an existing PulseBoard user</label>
            <div className="settings-webhook-input-row">
              <input
                id="member-email"
                type="email"
                placeholder="teammate@example.com"
                value={memberEmail}
                onChange={(event) => setMemberEmail(event.target.value)}
                required
              />
              <button type="submit" disabled={addingMember || !memberEmail.trim()}>
                <Plus size={17} />{addingMember ? 'Adding...' : 'Add member'}
              </button>
            </div>
            <p>The person must already have a PulseBoard account. They will be added as a regular member, not an administrator.</p>
          </form>
        )}

        {membersLoading ? (
          <div className="settings-empty-state">Loading team members...</div>
        ) : members.length === 0 ? (
          <div className="settings-empty-state">
            <Users size={25} />
            <strong>No team members found</strong>
            <span>Workspace members will appear here.</span>
          </div>
        ) : (
          <div className="settings-channel-list">
            {members.map((member) => (
              <div className="settings-channel-item" key={member.user_id}>
                <div className="settings-channel-icon"><Users size={19} /></div>
                <div className="settings-channel-details">
                  <strong>{member.email}</strong>
                  <span>User ID: {member.user_id}</span>
                  <span>Workspace role: <span className="settings-role-inline">{member.role}</span></span>
                </div>
                <span className={`settings-member-role ${member.role === 'admin' ? 'settings-member-admin' : ''}`}>
                  {member.role}
                </span>
                {isAdmin && member.role === 'member' && (
                  <button
                    type="button"
                    className="settings-delete-button"
                    onClick={() => handleRemoveMember(member)}
                    disabled={removingMemberId !== null}
                    aria-label={`Remove ${member.email} from this workspace`}
                  >
                    <Trash2 size={16} />
                    {removingMemberId === member.user_id ? 'Removing...' : 'Remove'}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
        {!isAdmin && <div className="settings-readonly-note"><ShieldCheck size={18} />Only workspace administrators can add or remove team members.</div>}
      </section>

      <section className="settings-section">
        <div className="settings-section-heading">
          <Crown size={19} />
          <div><h2>Subscription plan</h2><p>Your workspace plan and monitor allowance.</p></div>
          <button type="button" className="settings-refresh-button" onClick={loadPlan} disabled={planLoading} aria-label="Refresh subscription plan">
            <RefreshCw size={16} /> Refresh
          </button>
        </div>
        <div className="settings-plan-card">
          {planLoading ? (
            <div><span className="settings-plan-label">CURRENT PLAN</span><h3>Loading plan...</h3></div>
          ) : plan ? (
            <>
              <div>
                <span className="settings-plan-label">CURRENT PLAN</span>
                <h3>{plan.plan.toUpperCase()}</h3>
                <p>{plan.monitor_count} of {plan.max_monitors} monitors used · Minimum check interval: {plan.min_interval_seconds} seconds</p>
                <div className="settings-usage-track"><div className="settings-usage-fill" style={{ width: `${usage}%` }} /></div>
                <small>{plan.max_monitors - plan.monitor_count} monitor slot(s) remaining</small>
              </div>
              <span className="settings-plan-badge">{plan.plan.toUpperCase()}</span>
            </>
          ) : (
            <div><span className="settings-plan-label">CURRENT PLAN</span><h3>Unavailable</h3><p>Could not retrieve subscription details. Use Refresh to try again.</p></div>
          )}
        </div>
      </section>

      <section className="settings-section">
        <div className="settings-section-heading">
          <Webhook size={19} />
          <div><h2>Webhook alert channels</h2><p>Configure endpoints to receive workspace alerts.</p></div>
          <button type="button" className="settings-refresh-button" onClick={loadChannels} disabled={loading} aria-label="Refresh alert channels">
            <RefreshCw size={16} /> Refresh
          </button>
        </div>

        {isAdmin && (
          <form className="settings-webhook-form" onSubmit={handleCreate}>
            <label htmlFor="webhook-url">Webhook URL</label>
            <div className="settings-webhook-input-row">
              <input id="webhook-url" type="url" placeholder="https://example.com/webhook" value={targetUrl} onChange={(event) => setTargetUrl(event.target.value)} required />
              <button type="submit" disabled={saving || !targetUrl.trim()}><Plus size={17} />{saving ? 'Adding...' : 'Add webhook'}</button>
            </div>
            <p>Only HTTP and HTTPS webhook URLs are accepted. The server performs additional security validation.</p>
          </form>
        )}

        {loading ? <div className="settings-empty-state">Loading alert channels...</div> : channels.length === 0 ? (
          <div className="settings-empty-state"><Webhook size={25} /><strong>No webhook channels configured</strong><span>Add a webhook URL to start configuring alert notifications.</span></div>
        ) : (
          <div className="settings-channel-list">
            {channels.map((channel) => (
              <div className="settings-channel-item" key={channel.id}>
                <div className="settings-channel-icon"><Webhook size={19} /></div>
                <div className="settings-channel-details">
                  <strong>{channel.channel_type.toUpperCase()} webhook</strong>
                  <span>Channel ID: {channel.id}</span>
                  <span>Created: {new Date(channel.created_at).toLocaleString()}</span>
                </div>
                {isAdmin && <button type="button" className="settings-delete-button" onClick={() => handleDelete(channel.id)} disabled={deletingId === channel.id} aria-label={`Delete webhook ${channel.id}`}><Trash2 size={17} />{deletingId === channel.id ? 'Deleting...' : 'Delete'}</button>}
              </div>
            ))}
          </div>
        )}
      </section>

      {!isAdmin && <div className="settings-readonly-note"><ShieldCheck size={18} />Only workspace administrators can add or delete webhook channels.</div>}
    </div>
  )
}
