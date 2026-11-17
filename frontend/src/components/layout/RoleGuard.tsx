import React from 'react';
import { Navigate, useLocation, Link } from 'react-router-dom';
import { ShieldAlert, ArrowRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Role } from '../../types';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';

interface RoleGuardProps {
  allowedRoles: Role[];
  children: React.ReactNode;
}

export const RoleGuard: React.FC<RoleGuardProps> = ({ allowedRoles, children }) => {
  const { user, isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center">
        <div className="w-8 h-8 border-2 border-electricCyan border-t-transparent rounded-full animate-spin mb-3"></div>
        <p className="text-xs text-secondaryText tracking-wider uppercase font-mono font-semibold">Verifying Access Credentials...</p>
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  const isAuthorized = user.role === 'admin' || allowedRoles.includes(user.role);

  if (!isAuthorized) {
    return (
      <div className="max-w-2xl mx-auto py-16 px-4">
        <Card glow="critical" className="text-center p-8 bg-cardBg border-shieldBorder">
          <div className="w-14 h-14 rounded-full bg-statusRedBg border border-statusRedBorder flex items-center justify-center mx-auto mb-4 text-shieldCritical">
            <ShieldAlert className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-bold text-primaryText mb-2">Restricted Security Enclave</h2>
          <p className="text-secondaryText text-sm mb-6 max-w-md mx-auto">
            Your current account role (<span className="text-shieldWarning font-mono font-semibold">{user.role}</span>) does not possess clearance for this portal. This resource is strictly restricted to authorized personnel with roles: <span className="font-semibold text-primaryText">{allowedRoles.join(', ')}</span>.
          </p>

          <div className="bg-secondaryBg border border-shieldBorder rounded-xl p-4 mb-6 text-center space-y-2">
            <p className="text-xs text-secondaryText">
              To access this operational department, please authenticate using authorized departmental credentials:
            </p>
            <div className="pt-2">
              <Link to={`/login?redirect=${encodeURIComponent(location.pathname)}`}>
                <Button size="sm" variant="primary" className="bg-[#0F766E] hover:bg-[#0D655E] text-white">
                  Authenticate with Authorized Account <ArrowRight className="w-3.5 h-3.5 ml-1" />
                </Button>
              </Link>
            </div>
          </div>

          <div className="flex justify-center gap-3">
            <Link to="/hub">
              <Button variant="secondary" size="sm">Return to Platform Hub</Button>
            </Link>
            <Link to="/safety">
              <Button variant="secondary" size="sm">Public Safety Portal</Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  return <>{children}</>;
};
