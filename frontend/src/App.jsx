import { Suspense, lazy, useEffect, useState } from 'react';
import { Navigate, Route, Routes, useSearchParams } from 'react-router';
import { restore, useUser } from './lib/session.js';
import { Login } from './pages/Login.jsx';
import { NotFound } from './pages/NotFound.jsx';

// Loaded when needed, so a phone downloads only the voting screen.
const page = (load, name) => lazy(() => load().then((module) => ({ default: module[name] })));
const Dashboard = page(() => import('./pages/Dashboard.jsx'), 'Dashboard');
const Editor = page(() => import('./pages/Editor.jsx'), 'Editor');
const HostGame = page(() => import('./pages/HostGame.jsx'), 'HostGame');
const History = page(() => import('./pages/Results.jsx'), 'History');
const GameResults = page(() => import('./pages/Results.jsx'), 'GameResults');
const Play = page(() => import('./pages/Play.jsx'), 'Play');
const Shared = page(() => import('./pages/Shared.jsx'), 'Shared');
const Terms = page(() => import('./pages/Terms.jsx'), 'Terms');

/** Shows the page to a signed-in creator, the login to everybody else, on the same address. */
function Private({ children }) {
  const user = useUser();
  const [ready, setReady] = useState(Boolean(user));
  useEffect(() => { if (!ready) restore().finally(() => setReady(true)); }, [ready]);
  if (!ready) return null;
  return user ? children : <Login />;
}

function Home() {
  const [params] = useSearchParams();
  const next = params.get('next');
  // Only addresses inside this app, never "//evil.example".
  return next && /^\/[^/\\]/.test(next) ? <Navigate to={next} replace /> : <Dashboard />;
}

export function App() {
  return (
    <Suspense fallback={null}>
      <Routes>
        <Route path="/" element={<Private><Home /></Private>} />
        <Route path="/quiz/:uid" element={<Private><Editor /></Private>} />
        <Route path="/quiz/:uid/results" element={<Private><History /></Private>} />
        <Route path="/results/:gameUid" element={<Private><GameResults /></Private>} />
        <Route path="/host/:gameUid" element={<Private><HostGame /></Private>} />
        <Route path="/play/:joinCode" element={<Play />} />
        <Route path="/shared/:shareId" element={<Shared />} />
        <Route path="/terms" element={<Terms />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}
