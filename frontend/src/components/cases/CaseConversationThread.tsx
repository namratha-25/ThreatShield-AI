import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { dateLocale, useLabel, useLanguageChange } from '../../i18n';
import { MessageSquare, Lock, Globe, Send } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../ui/Button';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../api/client';

interface CaseConversationThreadProps {
  identifier: string; // complaint reference_id or case_id
  isCaseView?: boolean;
}

interface MessageItem {
  id: string;
  sender_name: string;
  sender_role: string;
  message: string;
  is_internal: boolean;
  created_at: string;
}

export const CaseConversationThread: React.FC<CaseConversationThreadProps> = ({
  identifier,
  isCaseView = false
}) => {
  const { t } = useTranslation();
  const label = useLabel();
  const { user, isAuthenticated } = useAuth();
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [isInternal, setIsInternal] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [isInvestigatorView, setIsInvestigatorView] = useState(false);

  const isInvestigator = isAuthenticated && user?.role !== 'citizen';

  const fetchMessages = async () => {
    setLoadError(null);
    try {
      const data = await apiRequest<{ messages: MessageItem[]; is_investigator_view?: boolean }>(`/complaints/${identifier}/messages`);
      setMessages(data.messages || []);
      setIsInvestigatorView(data.is_investigator_view || false);
    } catch (err: any) {
      setMessages([]);
      setLoadError(err.message || t('thread.theConversationCouldNotBeLoaded'));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) fetchMessages();
  }, [identifier, isAuthenticated]);
  useLanguageChange(() => { if (isAuthenticated) void fetchMessages(); });

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim()) return;

    setIsSending(true);
    try {
      await apiRequest(`/complaints/${identifier}/messages`, {
        method: 'POST',
        body: JSON.stringify({
          message: newMessage.trim(),
          is_internal: isInvestigator ? isInternal : false
        })
      });

      setNewMessage('');
      setIsInternal(false);
      await fetchMessages();
    } catch (err) {
      console.error('Error posting message', err);
    } finally {
      setIsSending(false);
    }
  };

  if (!isAuthenticated) {
    return (
      <p className="p-4 rounded-xl bg-cardBg border border-shieldBorder text-xs text-secondaryText">
        {t('thread.logInWithTheMobileNumber')}{' '}
        <Link to="/login" className="font-bold text-electricCyan underline">{t('thread.logIn')}</Link>
      </p>
    );
  }

  return (
    <div className="bg-cardBg border border-shieldBorder rounded-xl p-5 shadow-sm space-y-4">
      
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-shieldBorder">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-electricCyan/10 border border-electricCyan/20 flex items-center justify-center text-electricCyan">
            <MessageSquare className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-primaryText flex items-center gap-2">
              {isCaseView ? t('thread.investigatorCaseDocketNotes') : t('thread.investigationCitizenDialogue')}
              {isInvestigatorView && (
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-statusAmberBg border border-statusAmberBorder text-shieldWarning flex items-center gap-1">
                  <Lock className="w-3 h-3" /> {t('thread.privilegedView')}
                </span>
              )}
            </h4>
            <p className="text-[11px] text-secondaryText">
              {isCaseView ? t('thread.caseScopedAuditTrailAndCollaboration') : t('thread.sharedCommunicationStreamConnectingCitizensWith')}
            </p>
          </div>
        </div>
      </div>

      {/* Messages List */}
      <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
        {isLoading ? (
          <div className="py-6 text-center text-xs text-secondaryText">{t('thread.loadingThreadHistory')}</div>
        ) : loadError ? (
          <div role="alert" className="py-6 text-center text-xs text-statusRedText">{loadError}</div>
        ) : messages.length === 0 ? (
          <div className="py-6 text-center text-xs text-secondaryText bg-secondaryBg/40 rounded-lg border border-shieldBorder">
            {t('thread.noUpdatesPostedYetBeginThe')}
          </div>
        ) : (
          messages.map((m) => {
            const isInternalNote = m.is_internal;
            return (
              <div
                key={m.id}
                className={`p-3.5 rounded-xl border text-xs transition-all ${
                  isInternalNote
                    ? 'bg-statusAmberBg/40 border-statusAmberBorder'
                    : 'bg-secondaryBg/40 border-shieldBorder'
                }`}
              >
                <div className="flex items-center justify-between pb-1.5 mb-1.5 border-b border-shieldBorder/40">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-primaryText">{m.sender_name}</span>
                    <span className="text-[10px] font-mono uppercase font-semibold text-secondaryText">
                      ({label(m.sender_role)})
                    </span>
                    {isInternalNote && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-shieldWarning px-1.5 py-0.2 rounded bg-statusAmberBg border border-statusAmberBorder">
                        <Lock className="w-2.5 h-2.5" /> {t('thread.internalTeamNote')}
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] text-secondaryText">
                    {m.created_at ? new Date(m.created_at).toLocaleTimeString(dateLocale(), { hour: '2-digit', minute: '2-digit' }) : ''}
                  </span>
                </div>
                <p className="text-primaryText leading-relaxed whitespace-pre-line font-sans">
                  {m.message}
                </p>
              </div>
            );
          })
        )}
      </div>

      {/* Message Composer */}
      <form onSubmit={handleSend} className="pt-3 border-t border-shieldBorder space-y-3">
        {isInvestigator && (
          <div className="flex items-center justify-between p-2 rounded-lg bg-secondaryBg border border-shieldBorder text-xs">
            <span className="font-medium text-primaryText flex items-center gap-1.5">
              {isInternal ? <Lock className="w-3.5 h-3.5 text-shieldWarning" /> : <Globe className="w-3.5 h-3.5 text-electricCyan" />}
              {t('thread.postAs')} <strong className={isInternal ? 'text-shieldWarning' : 'text-electricCyan'}>{isInternal ? t('thread.internalSocNoteHiddenFromCitizen') : t('thread.publicCitizenUpdate')}</strong>
            </span>
            <div className="inline-flex items-center rounded-lg border border-shieldBorder p-0.5 bg-cardBg">
              <button
                type="button"
                onClick={() => setIsInternal(false)}
                className={`px-2.5 py-1 rounded text-[11px] font-semibold transition ${
                  !isInternal ? 'bg-secondaryBg text-primaryText font-bold shadow-xs' : 'text-secondaryText hover:text-primaryText'
                }`}
              >
                {t('thread.publicUpdate')}
              </button>
              <button
                type="button"
                onClick={() => setIsInternal(true)}
                className={`px-2.5 py-1 rounded text-[11px] font-semibold transition ${
                  isInternal ? 'bg-statusAmberBg text-shieldWarning font-bold border border-statusAmberBorder' : 'text-secondaryText hover:text-primaryText'
                }`}
              >
                {t('thread.internalNote')}
              </button>
            </div>
          </div>
        )}

        <div className="flex items-end gap-2">
          <div className="flex-1 space-y-1">
            <textarea
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              rows={2}
              placeholder={isInternal ? t('thread.recordInternalInvestigativeNoteAdmissibleIn') : t('thread.typeReplyOrEvidenceUpdateFor')}
              className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan placeholder:text-secondaryText/60"
            />
          </div>
          <Button type="submit" variant="primary" disabled={isSending || !newMessage.trim()} className="h-10 px-4">
            {isSending ? (
              <span className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
          </Button>
        </div>
      </form>
    </div>
  );
};
