
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Activity, LockKeyhole, Mail, Building2 } from 'lucide-react'
import { useAuth } from '../context/useAuth'
import './Login.css'

export default function Signup() {
  const navigate = useNavigate()
  const { signup } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [workspaceName, setWorkspaceName] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setSubmitting(true)

    try {
      await signup({
        email,
        password,
        workspace_name: workspaceName
      })
      navigate('/', { replace: true })
    } catch (err) {
      const detail = err.response?.data?.detail
      setError(
        typeof detail === 'string'
          ? detail
          : 'Unable to create your account. Please try again.'
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <div className="auth-brand">
          <div className="auth-brand-icon">
            <Activity size={23} />
          </div>
          <span>Pulse<span className="auth-brand-light">Board</span></span>
        </div>

        <div className="auth-heading">
          <h1>Create your account</h1>
          <p>Start monitoring your services with PulseBoard.</p>
        </div>

        <form className="auth-form" onSubmit={handleSubmit}>
          <label htmlFor="workspaceName">Workspace name</label>
          <div className="auth-input-wrapper">
            <Building2 size={18} />
            <input
              id="workspaceName"
              type="text"
              placeholder="My Workspace"
              value={workspaceName}
              onChange={(event) => setWorkspaceName(event.target.value)}
              autoComplete="organization"
              required
            />
          </div>

          <label htmlFor="signupEmail">Email address</label>
          <div className="auth-input-wrapper">
            <Mail size={18} />
            <input
              id="signupEmail"
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              required
            />
          </div>

          <label htmlFor="signupPassword">Password</label>
          <div className="auth-input-wrapper">
            <LockKeyhole size={18} />
            <input
              id="signupPassword"
              type="password"
              placeholder="At least 8 characters"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="new-password"
              minLength={8}
              maxLength={128}
              required
            />
          </div>

          {error && <div className="auth-error" role="alert">{error}</div>}

          <button className="auth-submit" type="submit" disabled={submitting}>
            {submitting ? 'Creating account...' : 'Create account'}
          </button>
        </form>

        <p className="auth-switch">
          Already have an account? <Link to="/login">Sign in</Link>
        </p>
      </section>
    </main>
  )
}
