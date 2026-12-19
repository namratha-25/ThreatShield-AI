import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { 
  MessageSquare, 
  Send, 
  AlertTriangle, 
  CheckCheck, 
  Check, 
  RefreshCw
} from 'lucide-react';
import { CaseMessage } from '../../types';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { useLabel, dateLocale, currentLang } from '../../i18n';

interface CaseCommunicationProps {
  caseId: string;
  currentUserRole?: string;
  currentUserName?: string;
}

export const CaseCommunication: React.FC<CaseCommunicationProps> = ({
  caseId,
  currentUserRole = 'cyber_defense',
  currentUserName = 'Chief Investigator Alex Mercer'
}) => {
  const label = useLabel();
  const { t } = useTranslation();
  const [messages, setMessages] = useState<CaseMessage[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [messageType, setMessageType] = useState<'general' | 'supervisor_instruction'>('general');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSending, setIsSending] = useState<boolean>(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const isSupervisor = currentUserRole === 'supervisor';

  useEffect(() => {
    fetchMessages();
    const interval = setInterval(fetchMessages, 8000);
    return () => clearInterval(interval);
  }, [caseId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const fetchMessages = async () => {
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('threatshield_token');
      const res = await fetch(`/api/cases/${caseId}/messages`, {
        headers: { ...(token ? { 'Accept-Language': currentLang(), Authorization: `Bearer ${token}` } : {}) }
      });
      if (res.ok) {
        const data = await res.json();
        setMessages(data.messages || []);
        // Automatically mark unread messages from the other party as read
        markUnreadAsRead(data.messages || []);
      }
    } catch (err) {
      console.error('Failed to load case messages:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const markUnreadAsRead = async (msgList: CaseMessage[]) => {
    const unreadIds = msgList
      .filter(m => !m.is_read && m.sender_role !== currentUserRole)
      .map(m => m.id);

    if (unreadIds.length === 0) return;

    try {
      const token = localStorage.getItem('token') || localStorage.getItem('threatshield_token');
      await fetch(`/api/cases/${caseId}/messages/read`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Accept-Language': currentLang(), Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ message_ids: unreadIds })
      });
    } catch (err) {
      console.error('Failed to mark messages read:', err);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim()) return;

    setIsSending(true);
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('threatshield_token');
      const actualType = isSupervisor ? messageType : 'general';
      const res = await fetch(`/api/cases/${caseId}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Accept-Language': currentLang(), Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          message: newMessage.trim(),
          message_type: actualType
        })
      });

      if (res.ok) {
        setNewMessage('');
        await fetchMessages();
      }
    } catch (err) {
      console.error('Failed to send message:', err);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="p-5 rounded-2xl bg-cardBg border border-shieldBorder shadow-card space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-shieldBorder">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-5 h-5 text-electricCyan" />
          <div>
            <h3 className="text-sm font-bold text-primaryText uppercase tracking-wider">
              {t('comm.investigationCommunicationDirectives')}
            </h3>
            <p className="text-[11px] text-secondaryText">
              {t('comm.officialCommandThreadBetweenAssignedInvestigator')}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={fetchMessages}
          className="p-1.5 rounded-lg hover:bg-secondaryBg text-secondaryText hover:text-primaryText transition text-xs flex items-center gap-1"
          title={t('comm.refreshMessages')}
        >
          <RefreshCw className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Messages Thread */}
      <div className="h-96 overflow-y-auto space-y-3.5 p-3 rounded-xl bg-secondaryBg/40 border border-shieldBorder/60">
        {isLoading ? (
          <div className="py-24 text-center text-secondaryText text-xs">
            <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-electricCyan" />
            {t('comm.loadingCommunicationThread')}
          </div>
        ) : messages.length === 0 ? (
          <div className="py-24 text-center text-secondaryText text-xs">
            <MessageSquare className="w-10 h-10 mx-auto mb-2 opacity-30 text-secondaryText" />
            <p className="font-semibold text-primaryText mb-1">{t('comm.noMessagesRecorded')}</p>
            <p className="text-secondaryText">{t('comm.useThisChannelToExchangeSupervisory')}</p>
          </div>
        ) : (
          messages.map((msg) => {
            const isDirective = msg.message_type === 'supervisor_instruction';
            const isSelf = msg.sender_role === currentUserRole || msg.sender_name === currentUserName;

            return (
              <div
                key={msg.id}
                className={`p-3.5 rounded-xl transition ${
                  isDirective
                    ? 'bg-statusYellowBg border-2 border-statusYellowBorder shadow-sm'
                    : isSelf
                    ? 'bg-electricCyan/10 border border-electricCyan/30 ml-8'
                    : 'bg-cardBg border border-shieldBorder mr-8'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-xs text-primaryText">{msg.sender_name}</span>
                    <Badge
                      variant={
                        msg.sender_role === 'supervisor' ? 'warning' : 'cyan'
                      }
                      className="text-[9px] py-0 px-1.5 font-mono"
                    >
                      {label(msg.sender_role)}
                    </Badge>
                    {isDirective && (
                      <span className="px-1.5 py-0.5 rounded bg-statusYellowBg text-black text-[9px] font-extrabold uppercase tracking-wider flex items-center gap-1 shadow-sm">
                        <AlertTriangle className="w-2.5 h-2.5" />{' '}{t('comm.supervisorDirective')}
                      </span>
                    )}
                  </div>

                  <span className="text-[10px] text-secondaryText font-mono">
                    {new Date(msg.created_at).toLocaleTimeString(dateLocale(), { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>

                <p className="text-xs text-primaryText leading-relaxed whitespace-pre-wrap font-normal">
                  {msg.message}
                </p>

                <div className="mt-2 pt-1 border-t border-shieldBorder/40 flex items-center justify-end text-[10px] text-secondaryText font-mono gap-1">
                  {msg.is_read ? (
                    <span className="flex items-center gap-0.5 text-shieldSuccess font-semibold">
                      <CheckCheck className="w-3 h-3" />{' '}{t('comm.read')}
                    </span>
                  ) : (
                    <span className="flex items-center gap-0.5 text-secondaryText">
                      <Check className="w-3 h-3" />{' '}{t('comm.delivered')}
                    </span>
                  )}
                </div>
              </div>
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Message Composer */}
      <form onSubmit={handleSendMessage} className="space-y-3">
        {isSupervisor && (
          <div className="flex items-center gap-4 text-xs">
            <span className="font-semibold text-secondaryText text-[11px] uppercase tracking-wider">{t('comm.messageType')}</span>
            <label className="flex items-center gap-1.5 cursor-pointer text-primaryText">
              <input
                type="radio"
                name="msg_type"
                value="general"
                checked={messageType === 'general'}
                onChange={() => setMessageType('general')}
                className="text-forestGreen focus:ring-forestGreen"
              />
              {t('comm.generalInquiryNote')}
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer text-statusYellowText font-semibold">
              <input
                type="radio"
                name="msg_type"
                value="supervisor_instruction"
                checked={messageType === 'supervisor_instruction'}
                onChange={() => setMessageType('supervisor_instruction')}
                className="text-statusYellowText focus:ring-amber-600"
              />
              {t('comm.formalSupervisorDirective')}
            </label>
          </div>
        )}

        <div className="flex gap-2">
          <input
            type="text"
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
            placeholder={
              isSupervisor
                ? messageType === 'supervisor_instruction'
                  ? t('comm.issueBindingSupervisoryInstructionEG')
                  : t('comm.postSupervisoryObservationOrQuery')
                : t('comm.replyToSupervisorOrPostInvestigation')
            }
            className="flex-1 px-3.5 py-2.5 rounded-xl bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan"
          />
          <Button
            type="submit"
            variant="primary"
            isLoading={isSending}
            disabled={!newMessage.trim() || isSending}
            className="px-4 text-xs font-semibold flex items-center gap-1.5"
          >
            <Send className="w-3.5 h-3.5" />{' '}{t('common.send')}
          </Button>
        </div>
      </form>
    </div>
  );
};
