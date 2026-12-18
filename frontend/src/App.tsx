import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider } from './context/AuthContext';
import { Layout } from './components/layout/Layout';
import { RoleGuard } from './components/layout/RoleGuard';
import { PlatformHub } from './pages/PlatformHub';
import { LoginPage } from './pages/LoginPage';
import { DefensePortal } from './pages/DefensePortal';
import { ForensicsPortal } from './pages/ForensicsPortal';
import { PublicSafetyPortal } from './pages/PublicSafetyPortal';
import { AuditPortal } from './pages/AuditPortal';
import { SteganographyStudioPage } from './pages/SteganographyStudioPage';

export const App: React.FC = () => {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <AuthProvider>
          <Layout>
          <Routes>
            {/* Platform Showcase Hub (Default Entry) */}
            <Route path="/" element={<PlatformHub />} />
            <Route path="/hub" element={<PlatformHub />} />
            <Route path="/login" element={<LoginPage />} />

            {/* Portal 1: AI Cyber Defense */}
            <Route
              path="/defense"
              element={
                <RoleGuard allowedRoles={['cyber_defense', 'soc_analyst', 'supervisor', 'admin']}>
                  <DefensePortal />
                </RoleGuard>
              }
            />

            {/* Portal 2: AI Digital Forensics */}
            <Route
              path="/forensics"
              element={
                <RoleGuard allowedRoles={['digital_forensics', 'admin']}>
                  <ForensicsPortal />
                </RoleGuard>
              }
            />

            {/* Steganography Studio (Independent Portal) */}
            <Route
              path="/steganography"
              element={
                <RoleGuard allowedRoles={['steganography_analyst', 'digital_forensics', 'cyber_defense', 'supervisor', 'admin']}>
                  <SteganographyStudioPage />
                </RoleGuard>
              }
            />

            {/* Portal 3: AI Public Cyber Safety */}
            <Route path="/safety" element={<PublicSafetyPortal />} />

            {/* Shared Audit Trail */}
            <Route
              path="/audit"
              element={
                <RoleGuard allowedRoles={['cyber_defense', 'digital_forensics', 'steganography_analyst', 'supervisor', 'admin']}>
                  <AuditPortal />
                </RoleGuard>
              }
            />

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Layout>
      </AuthProvider>
    </BrowserRouter>
  </ThemeProvider>
  );
};

export default App;
