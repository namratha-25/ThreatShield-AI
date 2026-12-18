import React, { useState, useEffect } from 'react';
import { MessageSquare, Lock, Globe, Send } from 'lucide-react';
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
  const { user, isAuthenticated } = useAuth();
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [senderName, setSenderName] = useState(user?.full_name || 'Citizen Reporter');
  const [isInternal, setIsInternal] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [isInvestigatorView, setIsInvestigatorView] = useState(false);

  const isInvestigator = isAuthenticated && (user?.role === 'cyber_defense' || user?.role === 'digital_forensics' || user?.role === 'admin' || user?.role === 'supervisor');

  const fetchMessages = async () => {
    try {
      const data = await apiRequest<{ messages: MessageItem[]; is_investigator_view?: boolean }>(`/complaints/${identifier}/messages`);
      setMessages(data.messages || []);
      setIsInvestigatorView(data.is_investigator_view || false);
    } catch (err) {
      console.error('Failed to load thread messages', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchMessages();
  }, [identifier]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim()) return;

    setIsSending(true);
    try {
      await apiRequest(`/complaints/${identifier}/messages`, {
        method: 'POST',
        body: JSON.stringify({
          sender_name: user?.full_name || senderName || 'Citizen',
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
              {isCaseView ? 'Investigator Case Docket Notes' : 'Investigation & Citizen Dialogue'}
              {isInvestigatorView && (
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-statusAmberBg border border-statusAmberBorder text-shieldWarning flex items-center gap-1">
                  <Lock className="w-3 h-3" /> Privileged View
                </span>
              )}
            </h4>
            <p className="text-[11px] text-secondaryText">
              {isCaseView ? 'Case-scoped audit trail and collaboration thread between investigators and citizen updates' : 'Shared communication stream connecting citizens with SOC incident responders'}
            </p>
          </div>
        </div>
      </div>

      {/* Messages List */}
      <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
        {isLoading ? (
          <div className="py-6 text-center text-xs text-secondaryText">Loading thread history...</div>
        ) : messages.length === 0 ? (
          <div className="py-6 text-center text-xs text-secondaryText bg-secondaryBg/40 rounded-lg border border-shieldBorder">
            No updates posted yet. Begin the conversation below.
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
                      ({m.sender_role.replace('_', ' ')})
                    </span>
                    {isInternalNote && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-shieldWarning px-1.5 py-0.2 rounded bg-statusAmberBg border border-statusAmberBorder">
                        <Lock className="w-2.5 h-2.5" /> Internal Team Note
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] text-secondaryText">
                    {m.created_at ? new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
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
              Post as: <strong className={isInternal ? 'text-shieldWarning' : 'text-electricCyan'}>{isInternal ? 'Internal SOC Note (Hidden from Citizen)' : 'Public Citizen Update'}</strong>
            </span>
            <div className="inline-flex items-center rounded-lg border border-shieldBorder p-0.5 bg-cardBg">
              <button
                type="button"
                onClick={() => setIsInternal(false)}
                className={`px-2.5 py-1 rounded text-[11px] font-semibold transition ${
                  !isInternal ? 'bg-secondaryBg text-primaryText font-bold shadow-xs' : 'text-secondaryText hover:text-primaryText'
                }`}
              >
                Public Update
              </button>
              <button
                type="button"
                onClick={() => setIsInternal(true)}
                className={`px-2.5 py-1 rounded text-[11px] font-semibold transition ${
                  isInternal ? 'bg-statusAmberBg text-shieldWarning font-bold border border-statusAmberBorder' : 'text-secondaryText hover:text-primaryText'
                }`}
              >
                Internal Note
              </button>
            </div>
          </div>
        )}

        <div className="flex items-end gap-2">
          <div className="flex-1 space-y-1">
            {!isAuthenticated && (
              <input
                type="text"
                value={senderName}
                onChange={(e) => setSenderName(e.target.value)}
                placeholder="Your Name (Victim / Citizen)"
                className="w-full mb-1.5 px-3 py-1.5 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan"
              />
            )}
            <textarea
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              rows={2}
              placeholder={isInternal ? 'Record internal investigative note (admissible in forensic ledger)...' : 'Type reply or evidence update for the investigation thread...'}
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
