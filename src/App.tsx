import { BrowserRouter, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import OpeningPage from './pages/OpeningPage';
import MainApplication from './pages/MainApplication';

function ApplicationRoutes() {
  const location = useLocation();
  const navigate = useNavigate();
  const opening = location.pathname === '/';
  return (
    <AnimatePresence mode="wait">
      {opening ? (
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
