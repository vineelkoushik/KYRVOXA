
import { useCallback, useEffect, useState } from 'react'
import { AuthContext } from './auth-context'
import api from '../services/api'

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(
    () => Boolean(localStorage.getItem('pulseboard_token'))
  )

  const clearSession = useCallback(() => {
    localStorage.removeItem('pulseboard_token')
    localStorage.removeItem('pulseboard_workspace_id')
    setUser(null)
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
    const token = localStorage.getItem('pulseboard_token')

    if (!token) return

    Promise.resolve()
      .then(() => loadCurrentUser())
      .catch(() => {
        clearSession()
      })
      .finally(() => {
        setLoading(false)
      })
  }, [loadCurrentUser, clearSession])

  const login = async (credentials) => {
    const response = await api.post('/auth/login', credentials)

    localStorage.setItem('pulseboard_token', response.data.access_token)

    try {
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

  const logout = () => {
    clearSession()
  }

  const value = {
    user,
    loading,
    isAuthenticated: Boolean(user),
    login,
    signup,
    logout
  }

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  )
}
