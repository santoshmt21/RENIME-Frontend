import { lazy, Suspense } from 'react';
import { BrowserRouter, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import OpeningPage from './pages/OpeningPage';
import MainApplication from './pages/MainApplication';

const AdminDashboard = lazy(() =>
  import('./pages/AdminDashboard').then((module) => ({
    default: module.AdminDashboard,
  })),
);

function ApplicationRoutes() {
  const location = useLocation();
  const navigate = useNavigate();
  const opening = location.pathname === '/';
  const admin = location.pathname.replace(/\/+$/, '') === '/admin';
  return (
    <AnimatePresence mode="wait">
      {admin ? (
        <motion.div key="admin" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.45 }}>
          <Suspense fallback={
            <main className="flex min-h-screen items-center justify-center bg-[#08080C] text-sm text-[#A1A1AA]">
              Loading admin dashboard…
            </main>
          }>
            <AdminDashboard />
          </Suspense>
        </motion.div>
      ) : opening ? (
        <motion.div key="opening" exit={{ opacity: 0 }} transition={{ duration: 0.55 }}>
          <OpeningPage onExplore={() => navigate('/home')} />
        </motion.div>
      ) : (
        <motion.div key="main" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.65 }}>
          <MainApplication />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default function App() {
  return <BrowserRouter><ApplicationRoutes /></BrowserRouter>;
}
