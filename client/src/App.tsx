import { BrowserRouter, Routes, Route, Link, useLocation } from 'react-router-dom'
import Dashboard from './pages/Dashboard'
import Sessions from './pages/Sessions'
import SessionDetail from './pages/SessionDetail'
import LiveMonitor from './pages/LiveMonitor'
import Coach from './pages/Coach'
import ThemeToggle from './components/ThemeToggle'

function Nav() {
  const { pathname } = useLocation()
  const links = [
    { to: '/', label: 'Dashboard' },
    { to: '/sessions', label: 'Sessions' },
    { to: '/live', label: 'Live' },
    { to: '/coach', label: 'Coach' },
  ]
  return (
    <nav className="border-b bg-background">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-6 px-6">
        <Link to="/" className="text-lg font-bold">🦀 Claw of Power</Link>
        <div className="flex gap-4">
          {links.map(l => (
            <Link
              key={l.to}
              to={l.to}
              className={`text-sm ${pathname === l.to ? 'text-foreground font-medium' : 'text-muted-foreground hover:text-foreground'}`}
            >
              {l.label}
            </Link>
          ))}
        </div>
        <div className="ml-auto"><ThemeToggle /></div>
      </div>
    </nav>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen bg-background">
        <Nav />
        <main className="mx-auto max-w-7xl p-6">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/sessions" element={<Sessions />} />
            <Route path="/session/:id" element={<SessionDetail />} />
            <Route path="/live" element={<LiveMonitor />} />
            <Route path="/coach" element={<Coach />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  )
}
