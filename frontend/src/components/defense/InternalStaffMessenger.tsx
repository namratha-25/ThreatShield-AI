import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { 
  Send, 
  Lock, 
  Plus 
} from 'lucide-react';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { Modal } from '../ui/Modal';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../api/client';
import { dateLocale } from '../../i18n';

interface InternalConversation {
  id: string;
  title: string;
  case_id?: string;
  case_number?: string;
  is_direct: boolean;
  created_by_name: string;
  participant_names: string[];
  last_message_preview?: string;
  last_message_at?: string;
}

interface InternalMessageItem {
  id: string;
  sender_name: string;
  sender_role: string;
  sender_badge?: string;
  message: string;
  created_at: string;
}

export const InternalStaffMessenger: React.FC = () => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [conversations, setConversations] = useState<InternalConversation[]>([]);
  const [selectedConv, setSelectedConv] = useState<InternalConversation | null>(null);
  const [messages, setMessages] = useState<InternalMessageItem[]>([]);
  const [newMessageText, setNewMessageText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSending, setIsSending] = useState(false);

  // New Conversation Modal
  const [newModalOpen, setNewModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [initialMsg, setInitialMsg] = useState('');

  useEffect(() => {
    fetchConversations();
  }, []);

  useEffect(() => {
    if (selectedConv) {
      fetchMessages(selectedConv.id);
    }
  }, [selectedConv]);

  const fetchConversations = async () => {
    setIsLoading(true);
    try {
      const data = await apiRequest<{ conversations: InternalConversation[] }>('/internal/messages/conversations');
      setConversations(data.conversations || []);
      if (data.conversations && data.conversations.length > 0 && !selectedConv) {
        setSelectedConv(data.conversations[0]);
      }
    } catch (err) {
      console.error('Failed to load internal conversations:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchMessages = async (convId: string) => {
    try {
      const data = await apiRequest<{ messages: InternalMessageItem[] }>(`/internal/messages/conversations/${convId}/messages`);
      setMessages(data.messages || []);
    } catch (err) {
      console.error('Failed to load internal messages:', err);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedConv || !newMessageText.trim()) return;

    setIsSending(true);
    try {
      await apiRequest(`/internal/messages/conversations/${selectedConv.id}/messages`, {
        method: 'POST',
        body: JSON.stringify({ message: newMessageText.trim() })
      });
      setNewMessageText('');
      await fetchMessages(selectedConv.id);
      await fetchConversations();
    } catch (err) {
      console.error('Failed to send internal message:', err);
    } finally {
      setIsSending(false);
    }
  };

  const handleCreateConversation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    try {
      await apiRequest('/internal/messages/conversations', {
        method: 'POST',
        body: JSON.stringify({
          title: newTitle.trim(),
          recipient_user_ids: [],
          initial_message: initialMsg.trim() || undefined
        })
      });
      setNewModalOpen(false);
      setNewTitle('');
      setInitialMsg('');
      await fetchConversations();
    } catch (err) {
      console.error('Failed to create internal channel:', err);
    }
  };

  return (
    <div className="space-y-4">
      {/* Privacy Notice Banner */}
      <div className="p-3.5 rounded-xl bg-[#E8EFE5] dark:bg-[#1E2B21] border border-[#CFD8CC] dark:border-[#2F4233] flex items-center justify-between text-xs">
        <div className="flex items-center gap-2 text-[#1B3322] dark:text-[#E2EDE3]">
          <Lock className="w-4 h-4 text-[#3D5A45]" />
          <span>
            <strong>{t('messenger.officialPersonnelInternalChannel')}</strong>{' '}{t('messenger.completelyIsolatedFromPublicComplainantsVisible')}
          </span>
        </div>
        <Button
          size="sm"
          variant="primary"
          onClick={() => setNewModalOpen(true)}
          className="text-xs font-semibold bg-[#3D5A45] hover:bg-[#2E4534] text-white shrink-0"
        >
          <Plus className="w-3.5 h-3.5 mr-1" />{' '}{t('messenger.newConsultationThread')}
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Conversations List (Left) */}
        <div className="lg:col-span-4 space-y-2.5">
          <span className="text-xs font-bold text-[#1B3322] dark:text-[#E2EDE3] uppercase tracking-wider block mb-1">
            {t('messenger.activeStaffThreads', { count: conversations.length })}
          </span>

          {isLoading ? (
            <div className="p-6 text-center text-xs text-[#5E7262] border border-dashed border-[#CFD8CC] rounded-xl bg-white dark:bg-[#1B261D]">
              {t('messenger.loadingInternalThreads')}
            </div>
          ) : conversations.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#5E7262] border border-dashed border-[#CFD8CC] rounded-xl bg-white dark:bg-[#1B261D]">
              {t('messenger.noActiveInternalConsultationThreads')}
            </div>
          ) : (
            conversations.map((c) => {
              const isSelected = selectedConv?.id === c.id;
              return (
                <div
                  key={c.id}
                  onClick={() => setSelectedConv(c)}
                  className={`p-3 rounded-xl border transition cursor-pointer text-xs ${
                    isSelected
                      ? 'bg-white dark:bg-[#202E23] border-[#3D5A45] dark:border-[#8BB094] shadow-sm ring-1 ring-[#3D5A45]'
                      : 'bg-white dark:bg-[#1B261D] border-[#CFD8CC] dark:border-[#2E3E30] hover:border-[#3D5A45]'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold text-[#1B3322] dark:text-[#E2EDE3] truncate">
                      {c.title}
                    </span>
                    {c.case_number && (
                      <span className="font-mono text-[9px] bg-[#E8EFE5] dark:bg-[#253728] text-[#3D5A45] dark:text-[#8BB094] px-1 py-0.5 rounded font-bold shrink-0">
                        {c.case_number}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[#5E7262] dark:text-[#8FA192] line-clamp-1 mb-1.5">
                    {c.last_message_preview || t('messenger.noMessagesYet')}
                  </p>
                  <div className="flex items-center justify-between text-[10px] text-[#5E7262] dark:text-[#8FA192]">
                    <span className="truncate max-w-36">{t('messenger.by', { created_by_name: c.created_by_name })}</span>
                    <span>{c.last_message_at ? new Date(c.last_message_at).toLocaleTimeString(dateLocale(), { hour: '2-digit', minute: '2-digit' }) : ''}</span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Message Thread (Right) */}
        <div className="lg:col-span-8">
          {selectedConv ? (
            <Card className="p-5 bg-white dark:bg-[#1B261D] border-[#CFD8CC] dark:border-[#2E3E30] shadow-sm flex flex-col h-[520px]">
              {/* Header */}
              <div className="pb-3 border-b border-[#CFD8CC]/50 dark:border-[#2E3E30] flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-[#1B3322] dark:text-[#E2EDE3]">
                    {selectedConv.title}
                  </h3>
                  <span className="text-[11px] text-[#5E7262] dark:text-[#8FA192] block mt-0.5">
                    {t('messenger.participants', { names: selectedConv.participant_names?.join(', ') || t('messenger.authorizedStaff') })}
                  </span>
                </div>
                <Badge variant="cyan" className="font-mono text-[10px]">
                  {t('messenger.internalOnly')}
                </Badge>
              </div>

              {/* Messages Body */}
              <div className="flex-1 overflow-y-auto py-4 space-y-3">
                {messages.length === 0 ? (
                  <div className="py-16 text-center text-xs text-[#5E7262]">
                    {t('messenger.noMessagesRecordedInThisConsultation')}
                  </div>
                ) : (
                  messages.map((m) => {
                    const isMe = m.sender_name === user?.full_name;
                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
                      >
                        <div className="flex items-center gap-1.5 mb-1 text-[10px] text-[#5E7262] dark:text-[#8FA192]">
                          <span className="font-bold text-[#1B3322] dark:text-[#E2EDE3]">{m.sender_name}</span>
                          {m.sender_badge && (
                            <span className="font-mono font-bold bg-[#E8EFE5] dark:bg-[#253728] text-[#3D5A45] px-1 py-0.2 rounded">
                              {m.sender_badge}
                            </span>
                          )}
                          <span>•</span>
                          <span>{new Date(m.created_at).toLocaleTimeString(dateLocale(), { hour: '2-digit', minute: '2-digit' })}</span>
                        </div>
                        <div
                          className={`p-3 rounded-xl max-w-lg text-xs leading-relaxed ${
                            isMe
                              ? 'bg-[#3D5A45] text-white rounded-tr-none'
                              : 'bg-[#F7F9F5] dark:bg-[#152017] text-[#1B3322] dark:text-[#E2EDE3] border border-[#CFD8CC] dark:border-[#2E3E30] rounded-tl-none'
                          }`}
                        >
                          {m.message}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Compose Box */}
              <form onSubmit={handleSendMessage} className="pt-3 border-t border-[#CFD8CC]/50 dark:border-[#2E3E30] flex gap-2">
                <input
                  type="text"
                  value={newMessageText}
                  onChange={(e) => setNewMessageText(e.target.value)}
                  placeholder={t('messenger.typeInternalTacticalInstructionEvidenceLink')}
                  className="flex-1 bg-[#F7F9F5] dark:bg-[#152017] border border-[#CFD8CC] dark:border-[#2E3E30] rounded-lg px-3 py-2 text-xs text-[#1B3322] dark:text-[#E2EDE3] focus:outline-none focus:border-[#3D5A45]"
                  disabled={isSending}
                />
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  isLoading={isSending}
                  className="bg-[#3D5A45] hover:bg-[#2E4534] text-white text-xs font-semibold px-4"
                >
                  <Send className="w-3.5 h-3.5 mr-1" />{' '}{t('common.send')}
                </Button>
              </form>
            </Card>
          ) : (
            <div className="p-16 text-center text-xs text-[#5E7262] border border-dashed border-[#CFD8CC] rounded-xl bg-white dark:bg-[#1B261D]">
              {t('messenger.selectAnInternalThreadFromThe')}
            </div>
          )}
        </div>
      </div>

      {/* New Consultation Modal */}
      {newModalOpen && (
        <Modal
          isOpen={newModalOpen}
          onClose={() => setNewModalOpen(false)}
          title={t('messenger.startInternalStaffConsultationThread')}
        >
          <form onSubmit={handleCreateConversation} className="space-y-4 text-xs">
            <div>
              <label className="block font-semibold text-[#1B3322] dark:text-[#E2EDE3] mb-1">
                {t('messenger.threadSubjectTacticalObjective')}
              </label>
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder={t('messenger.eGForensicLsbPayloadCoordination')}
                className="w-full p-2.5 rounded-lg border border-[#CFD8CC] dark:border-[#2E3E30] bg-[#F7F9F5] dark:bg-[#152017] text-[#1B3322] dark:text-[#E2EDE3]"
                required
              />
            </div>

            <div>
              <label className="block font-semibold text-[#1B3322] dark:text-[#E2EDE3] mb-1">
                {t('messenger.initialConsultationNote')}
              </label>
              <textarea
                rows={3}
                value={initialMsg}
                onChange={(e) => setInitialMsg(e.target.value)}
                placeholder={t('messenger.shareImmediateForensicFindingsBankLien')}
                className="w-full p-2.5 rounded-lg border border-[#CFD8CC] dark:border-[#2E3E30] bg-[#F7F9F5] dark:bg-[#152017] text-[#1B3322] dark:text-[#E2EDE3]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setNewModalOpen(false)}
              >
                {t('common.cancel')}
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                className="bg-[#3D5A45] hover:bg-[#2E4534] text-white font-semibold"
              >
                {t('messenger.createThread')}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
