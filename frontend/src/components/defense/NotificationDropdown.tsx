import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ListenButton } from '../../voice/speech';
import { currentLang, dateLocale, useLabel, useLanguageChange } from '../../i18n';
import { Bell, Check, CheckCheck, Clock, ShieldAlert, FileText, AlertTriangle } from 'lucide-react';
import { Notification } from '../../types';
import { Badge } from '../ui/Badge';
import { NOTIFICATIONS_CHANGED } from '../safety/alertText';

/** The API sends UTC times without a zone. */
const utcDate = (iso: string) => new Date(/Z$|[+-]\d\d:\d\d$/.test(iso) ? iso : `${iso}Z`);

interface NotificationDropdownProps {
  onSelectCase?: (caseId: string) => void;
  /** Set for citizens: opens the weekly scam alerts. */
  onSelectAlert?: () => void;
}

export const NotificationDropdown: React.FC<NotificationDropdownProps> = ({ onSelectCase, onSelectAlert }) => {
  const { t } = useTranslation();
  const label = useLabel();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [filterUnreadOnly, setFilterUnreadOnly] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 10000);
    window.addEventListener(NOTIFICATIONS_CHANGED, fetchNotifications);
    return () => {
      clearInterval(interval);
      window.removeEventListener(NOTIFICATIONS_CHANGED, fetchNotifications);
    };
  }, [filterUnreadOnly]);

  useLanguageChange(() => { void fetchNotifications(); });

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const fetchNotifications = async () => {
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('threatshield_token');
      const url = filterUnreadOnly ? '/api/notifications?unread_only=true' : '/api/notifications';
      const res = await fetch(url, {
        headers: { 'Accept-Language': currentLang(), ...(token ? { 'Accept-Language': currentLang(), Authorization: `Bearer ${token}` } : {}) }
      });
      if (res.ok) {
        const data = await res.json();
        setNotifications(data.notifications || []);
        setUnreadCount(data.unread_count || 0);
      }
    } catch (err) {
      console.error('Failed to fetch notifications:', err);
    }
  };

  const handleMarkAsRead = async (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('threatshield_token');
      const res = await fetch(`/api/notifications/${id}/read`, {
        method: 'PATCH',
        headers: { ...(token ? { 'Accept-Language': currentLang(), Authorization: `Bearer ${token}` } : {}) }
      });
      if (res.ok) {
        setNotifications(prev =>
          prev.map(n => (n.id === id ? { ...n, is_read: true, read_at: new Date().toISOString() } : n))
        );
        setUnreadCount(prev => Math.max(0, prev - 1));
        window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));
      }
    } catch (err) {
      console.error('Failed to mark notification read:', err);
    }
  };

  const handleMarkAllRead = async () => {
    setIsLoading(true);
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('threatshield_token');
      const res = await fetch('/api/notifications/mark-all-read', {
        method: 'POST',
        headers: { ...(token ? { 'Accept-Language': currentLang(), Authorization: `Bearer ${token}` } : {}) }
      });
      if (res.ok) {
        setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
        setUnreadCount(0);
        window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));
      }
    } catch (err) {
      console.error('Failed to mark all notifications read:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleNotificationClick = async (notif: Notification) => {
    if (!notif.is_read) {
      await handleMarkAsRead(notif.id);
    }
    if (notif.case_id && onSelectCase) {
      onSelectCase(notif.case_id);
      setIsOpen(false);
    } else if (notif.notification_type === 'scam_alert' && onSelectAlert) {
      onSelectAlert();
      setIsOpen(false);
    }
  };

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'case_assignment':
        return <ShieldAlert className="w-4 h-4 text-electricCyan" />;
      case 'scam_alert':
      case 'supervisor_instruction':
        return <AlertTriangle className="w-4 h-4 text-statusYellowText" />;
      case 'file_upload':
        return <FileText className="w-4 h-4 text-emerald-400" />;
      default:
        return <Clock className="w-4 h-4 text-secondaryText" />;
    }
  };

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="relative p-2 rounded-xl bg-secondaryBg hover:bg-cardBg border border-shieldBorder text-secondaryText hover:text-primaryText transition flex items-center justify-center focus:outline-none focus:ring-1 focus:ring-electricCyan"
        title={onSelectAlert ? t('bell.notifications') : t('bell.caseNotificationsSupervisorDirectives')}
        aria-label={t('bell.notificationsUnread', { unreadCount })}
        aria-expanded={isOpen}
      >
        <Bell className="w-5 h-5" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-statusRedBg text-[10px] font-bold text-white shadow-lg animate-pulse">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="fixed inset-x-3 top-16 sm:absolute sm:inset-x-auto sm:top-auto sm:right-0 mt-2 sm:w-96 rounded-2xl bg-cardBg border border-shieldBorder shadow-2xl z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-shieldBorder bg-secondaryBg/80">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-electricCyan" />
              <span className="text-xs font-bold uppercase tracking-wider text-primaryText">{t('bell.notifications')}</span>
              {unreadCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-statusRedBg text-statusRedText text-[10px] font-bold border border-statusRedBorder">
                  {t('bell.new', { unreadCount })}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setFilterUnreadOnly(!filterUnreadOnly)}
                className={`text-[11px] px-2 py-0.5 rounded transition ${
                  filterUnreadOnly ? 'bg-electricCyan/20 text-electricCyan font-semibold' : 'text-secondaryText hover:text-primaryText'
                }`}
              >
                {filterUnreadOnly ? t('bell.showingUnread') : t('bell.filterUnread')}
              </button>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  disabled={isLoading}
                  className="text-[11px] text-electricCyan hover:underline font-medium disabled:opacity-50"
                >
                  {t('bell.markAllRead')}
                </button>
              )}
            </div>
          </div>

          {/* List */}
          <div className="max-h-80 overflow-y-auto divide-y divide-shieldBorder/40">
            {notifications.length === 0 ? (
              <div className="p-8 text-center text-secondaryText text-xs">
                <CheckCheck className="w-8 h-8 mx-auto mb-2 opacity-40 text-emerald-400" />
                {filterUnreadOnly ? t('bell.noUnreadNotificationsAtThisTime') : t('bell.noNotificationsAtThisTime')}
              </div>
            ) : (
              notifications.map((notif) => (
                <div
                  key={notif.id}
                  onClick={() => handleNotificationClick(notif)}
                  className={`p-3 text-left transition cursor-pointer hover:bg-secondaryBg/60 flex items-start gap-3 ${
                    notif.is_read ? 'opacity-75 bg-cardBg' : 'bg-secondaryBg/30 border-l-2 border-electricCyan'
                  }`}
                >
                  <div className="mt-0.5 p-1.5 rounded-lg bg-secondaryBg border border-shieldBorder shrink-0">
                    {getTypeIcon(notif.notification_type)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <h4 className="text-xs font-semibold text-primaryText break-words min-w-0">{notif.title}</h4>
                      <span className="text-[10px] text-secondaryText shrink-0 font-mono">
                        {utcDate(notif.created_at).toLocaleString(dateLocale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <p className="text-[11px] text-secondaryText line-clamp-2 leading-relaxed mb-1.5">
                      {notif.message}
                    </p>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        {notif.case_number && (
                          <Badge variant="cyan" className="text-[9px] px-1.5 py-0 font-mono">
                            {notif.case_number}
                          </Badge>
                        )}
                        <Badge
                          variant={notif.priority === 'critical' || notif.priority === 'high' ? 'critical' : 'neutral'}
                          className="text-[9px] px-1.5 py-0"
                        >
                          {label(notif.priority)}
                        </Badge>
                      </div>
                      {!notif.is_read && (
                        <button
                          type="button"
                          onClick={(e) => handleMarkAsRead(notif.id, e)}
                          className="text-[10px] text-secondaryText hover:text-electricCyan flex items-center gap-0.5 font-medium"
                          title={t('bell.markAsRead')}
                        >
                          <Check className="w-3 h-3" />{' '}{t('bell.read')}
                        </button>
                      )}
                    </div>
                    <div className="mt-2" onClick={(e) => e.stopPropagation()}>
                      <ListenButton auto={!notif.is_read} text={`${notif.title}. ${notif.message}`} />
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Footer */}
          <div className="p-2 border-t border-shieldBorder bg-secondaryBg/40 text-center text-[10px] text-secondaryText font-mono">
            {onSelectAlert ? t('bell.selectAScamAlertToRead') : t('bell.directivesAssignmentUpdatesSyncLive')}
          </div>
        </div>
      )}
    </div>
  );
};
