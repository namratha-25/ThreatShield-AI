import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Shield, FileSearch, HelpCircle, Activity, LogOut, LayoutGrid, Menu, X, User as UserIcon, Eye } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { PORTAL_ROLES } from '../../types';
import { Badge } from '../ui/Badge';
import { Modal } from '../ui/Modal';
import { BrandLogo } from '../ui/BrandLogo';
import { useLabel } from '../../i18n';
import { LanguageSwitch } from './LanguageSwitch';
import { ThemeToggle } from './ThemeToggle';
import { PersonnelProfileCard } from './PersonnelProfileCard';
import { NotificationDropdown } from '../defense/NotificationDropdown';

export const Navbar: React.FC = () => {
  const { t } = useTranslation();
  const label = useLabel();
  const { user, logout, isAuthenticated } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const portalTabs = [
    { name: t('nav.platformHub'), path: '/', icon: LayoutGrid, color: 'text-primaryText' },
    { name: t('nav.cyberDefense'), path: '/defense', icon: Shield, color: 'text-[#3D5A45] dark:text-[#789A80]' },
    { name: t('nav.steganographyStudio'), path: '/steganography', icon: Eye, color: 'text-[#0F766E] dark:text-[#2DD4BF]' },
    { name: t('nav.digitalForensics'), path: '/forensics', icon: FileSearch, color: 'text-[#5D5179] dark:text-[#9F92BD]' },
    { name: t('nav.publicCyberSafety'), path: '/safety', icon: HelpCircle, color: 'text-[#1E5E2E] dark:text-[#8BC79A]' },
    { name: t('nav.auditTrail'), path: '/audit', icon: Activity, color: 'text-secondaryText' },
  ].filter(tab => {
    const allowed = PORTAL_ROLES[tab.path];
    return !user || !allowed || allowed.includes(user.role);
  });

  // With many portals in the bar there is no room for the name and role; the profile button still shows them.
  const showIdentity = portalTabs.length <= 3;

  const isTabActive = (path: string) => {
    if (path === '/') {
      return location.pathname === '/' || location.pathname === '/hub';
    }
    return location.pathname.startsWith(path);
  };

  return (
    <header className="sticky top-0 z-40 bg-cardBg/95 backdrop-blur-md border-b border-shieldBorder shadow-subtle">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2">
        
        {/* Brand & Tagline */}
        <div className="flex items-center gap-2 shrink-0 min-w-0">
          <BrandLogo size="md" linkTo="/" taglineResponsive={true} textClassName="max-sm:hidden" />
        </div>

        {/* Desktop Portal Links */}
        <nav className="hidden xl:flex items-center gap-1">
          {portalTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = isTabActive(tab.path);
            return (
              <Link
                key={tab.path}
                to={tab.path}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  isActive
                    ? 'bg-secondaryBg text-primaryText border border-shieldBorder shadow-sm'
                    : 'text-secondaryText hover:text-primaryText hover:bg-secondaryBg'
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? tab.color : 'text-secondaryText'}`} />
                {tab.name}
              </Link>
            );
          })}
        </nav>

        {/* User Identity / Actions */}
        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
          <LanguageSwitch />
          <div className="hidden md:block"><ThemeToggle /></div>

          {isAuthenticated && user ? (
            <div className="flex items-center gap-1.5 sm:gap-3">
              {user.role === 'citizen' && (
                <NotificationDropdown key={user.id} onSelectAlert={() => navigate('/safety?tab=alerts')} />
              )}
              <button
                type="button"
                onClick={() => setIsProfileModalOpen(true)}
                title={t('nav.viewAuthenticatedPersonnelCredentials')}
                className="flex items-center gap-2 text-left p-1 sm:p-1.5 rounded-xl hover:bg-secondaryBg border border-transparent hover:border-shieldBorder transition group"
              >
                <div className="w-8 h-8 rounded-lg bg-[#E8EFE5] dark:bg-[#1E2B21] border border-[#CFD8CC] dark:border-[#2F4233] flex items-center justify-center text-[#3D5A45] dark:text-[#8BB094] group-hover:scale-105 transition-transform shrink-0">
                  <UserIcon className="w-4 h-4" />
                </div>
                <div className={`hidden ${showIdentity ? 'lg:flex' : ''} flex-col`}>
                  <span className="text-xs font-bold text-primaryText group-hover:text-forestGreen transition">
                    {user.full_name}
                  </span>
                  <span className="text-[10px] text-secondaryText font-mono">
                    {user.role === 'citizen'
                      ? (user.mobile_number ? `+91 ${user.mobile_number}` : t('nav.citizenComplainant'))
                      : (user.badge_number ? `${user.badge_number} • ${user.designation || user.role.replace('_', ' ').toUpperCase()}` : user.role.toUpperCase())}
                  </span>
                </div>
              </button>
              <Badge
                variant={user.role === 'citizen' ? 'success' : user.role === 'cyber_defense' ? 'cyan' : user.role === 'supervisor' ? 'cyan' : user.role === 'digital_forensics' ? 'violet' : 'success'}
                className={`hidden ${showIdentity ? 'lg:inline-flex' : ''}`}
              >
                {label(user.role)}
              </Badge>
              <button
                onClick={handleLogout}
                title={t('nav.signOutOfThreatshieldAi')}
                className="p-2 rounded-lg text-secondaryText hover:text-shieldCritical hover:bg-statusRedBg transition border border-transparent hover:border-statusRedBorder"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <Link
              to="/login"
              className="px-2.5 sm:px-4 py-1.5 text-xs font-semibold rounded-lg bg-[#3D5A45] hover:bg-[#2E4534] text-white shadow-sm transition whitespace-nowrap"
            >
              <span className="2xl:hidden">{t('nav.signIn')}</span>
              <span className="hidden 2xl:inline">{t('nav.signInCitizenPortal')}</span>
            </Link>
          )}

          {/* Mobile Menu Toggle Button */}
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="xl:hidden p-2 rounded-lg text-secondaryText hover:text-primaryText hover:bg-secondaryBg border border-shieldBorder transition"
            aria-label={t('nav.toggleNavigationMenu')}
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

      </div>

      {/* Mobile/Tablet Dropdown Navigation */}
      {mobileMenuOpen && (
        <div className="xl:hidden px-4 pt-2 pb-4 border-t border-shieldBorder bg-cardBg shadow-lg space-y-1">
          <div className="md:hidden pb-2 mb-2 border-b border-shieldBorder flex items-center justify-between">
            <span className="text-xs font-semibold text-secondaryText">{t('nav.themeMode')}</span>
            <ThemeToggle />
          </div>
          {portalTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = isTabActive(tab.path);
            return (
              <Link
                key={tab.path}
                to={tab.path}
                onClick={() => setMobileMenuOpen(false)}
                className={`flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium transition ${
                  isActive
                    ? 'bg-secondaryBg text-primaryText border border-shieldBorder shadow-sm'
                    : 'text-secondaryText hover:text-primaryText hover:bg-secondaryBg'
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? tab.color : 'text-secondaryText'}`} />
                <span>{tab.name}</span>
              </Link>
            );
          })}
        </div>
      )}

      {/* Personnel Profile Warrant Modal */}
      {isAuthenticated && user && (
        <Modal
          isOpen={isProfileModalOpen}
          onClose={() => setIsProfileModalOpen(false)}
          title={t('nav.officialPersonnelCredentialsWarrantProfile')}
        >
          <PersonnelProfileCard 
            user={user} 
            onClose={() => setIsProfileModalOpen(false)}
            onSelectCase={(caseId) => {
              setIsProfileModalOpen(false);
              navigate(`/defense?case=${caseId}`);
            }}
          />
        </Modal>
      )}
    </header>
  );
};
