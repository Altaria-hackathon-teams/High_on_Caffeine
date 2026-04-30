import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import { AppProvider } from './context/AppContext';
import { LandingPage } from './pages/LandingPage';
import { ScanningPage } from './pages/ScanningPage';
import { AuditFailPage } from './pages/AuditFailPage';
import { AuditPassPage } from './pages/AuditPassPage';
import { ConstitutionReviewPage } from './pages/ConstitutionReviewPage';
import { DashboardPage } from './pages/DashboardPage';

function AnimatedRoutes() {
  const location = useLocation();
  return (
    <AnimatePresence mode="wait" initial={false}>
      <Routes location={location} key={location.pathname}>
        <Route path="/" element={<LandingPage />} />
        <Route path="/scanning" element={<ScanningPage />} />
        <Route path="/audit/fail" element={<AuditFailPage />} />
        <Route path="/audit/pass" element={<AuditPassPage />} />
        <Route path="/constitution" element={<ConstitutionReviewPage />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        {/* Fallback */}
        <Route path="*" element={<LandingPage />} />
      </Routes>
    </AnimatePresence>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppProvider>
        <AnimatedRoutes />
      </AppProvider>
    </BrowserRouter>
  );
}
