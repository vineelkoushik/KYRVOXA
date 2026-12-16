import { useCallback, useEffect, useState } from 'react'
import { AuthContext } from './auth-context'
import api, {
  clearAccessToken,
  refreshAccessToken,
  setAccessToken
} from '../services/api'
import { getMyWorkspaces } from '../services/workspace-service'

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  const clearSession = useCallback(() => {
    clearAccessToken()
    localStorage.removeItem('pulseboard_token')
    localStorage.removeItem('pulseboard_workspace_id')
    setUser(null)
  }, [])

  const resolveWorkspaceSelection = useCallback(async () => {
    const workspaces = await getMyWorkspaces()

    if (!Array.isArray(workspaces) || workspaces.length === 0) {
      throw new Error('Your account does not belong to a workspace.')
    }

    const savedWorkspaceId = localStorage.getItem('pulseboard_workspace_id')
    const selectedWorkspace =
      workspaces.find(
        (workspace) =>
          String(workspace.workspace_id) === String(savedWorkspaceId)
      ) || workspaces[0]

    localStorage.setItem(
      'pulseboard_workspace_id',
      String(selectedWorkspace.workspace_id)
    )

    return selectedWorkspace
  }, [])

  const loadCurrentUser = useCallback(async () => {
    const response = await api.get('/auth/me')
    const currentUser = response.data

    if (currentUser.workspace_id) {
      localStorage.setItem(
        'pulseboard_workspace_id',
        String(currentUser.workspace_id)
      )
    }

    setUser(currentUser)
    return currentUser
  }, [])

  useEffect(() => {
    let active = true

    const handleSessionExpired = () => {
      clearSession()
    }

    window.addEventListener(
      'pulseboard:session-expired',
      handleSessionExpired
    )

    const restoreSession = async () => {
      try {
        const token = await refreshAccessToken()

        if (!active) return

        setAccessToken(token)
        await resolveWorkspaceSelection()
        await loadCurrentUser()
      } catch {
        if (active) {
          clearSession()
        }
      } finally {
        if (active) {
          setLoading(false)
        }
      }
    }

    restoreSession()

    return () => {
      active = false
      window.removeEventListener(
        'pulseboard:session-expired',
        handleSessionExpired
      )
    }
  }, [clearSession, loadCurrentUser, resolveWorkspaceSelection])

  const switchWorkspace = async (workspaceId) => {
    const previousWorkspaceId = localStorage.getItem('pulseboard_workspace_id')

    localStorage.setItem('pulseboard_workspace_id', String(workspaceId))

    try {
      return await loadCurrentUser()
    } catch (error) {
      if (previousWorkspaceId) {
        localStorage.setItem('pulseboard_workspace_id', previousWorkspaceId)
      } else {
        localStorage.removeItem('pulseboard_workspace_id')
      }
      throw error
    }
  }

  const login = async (credentials) => {
    const response = await api.post('/auth/login', credentials)

    setAccessToken(response.data.access_token)

    try {
      await resolveWorkspaceSelection()
      return await loadCurrentUser()
    } catch (error) {
      clearSession()
      throw error
    }
  }

  const signup = async (details) => {
    await api.post('/auth/signup', details)

    return login({
      email: details.email,
      password: details.password
    })
  }

  const logout = async () => {
    try {
      await api.post(
        '/auth/logout',
        {},
        { skipAuthRefresh: true }
      )
    } finally {
      clearSession()
    }
  }

  const value = {
    user,
    loading,
    isAuthenticated: Boolean(user),
    login,
    signup,
    logout,
    switchWorkspace
  }

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  )
}
