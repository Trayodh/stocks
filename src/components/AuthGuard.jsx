import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function AuthGuard({ children }) {
  const { user, loading } = useAuth()
  const navigate = useNavigate()

  useEffect(() => {
    if (!loading && !user) navigate('/auth', { replace: true })
  }, [user, loading, navigate])

  if (loading) {
    return (
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        height: '100vh', flexDirection: 'column', gap: 16,
      }}>
        <div className="spinner" />
        <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Loading your account…</div>
      </div>
    )
  }

  return user ? children : null
}
