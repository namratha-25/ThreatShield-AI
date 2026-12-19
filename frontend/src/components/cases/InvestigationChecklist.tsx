import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { 
  CheckCircle2, 
  Clock, 
  CircleDot, 
  User, 
  Calendar, 
  CheckSquare, 
  AlertCircle
} from 'lucide-react';
import { Badge } from '../ui/Badge';
import { errorText } from '../../api/client';
import { dateLocale, currentLang } from '../../i18n';

interface InvestigationChecklistProps {
  caseData: any;
  onChecklistUpdated: (updatedCase: any) => void;
}

export const InvestigationChecklist: React.FC<InvestigationChecklistProps> = ({
  caseData,
  onChecklistUpdated
}) => {
  const { t } = useTranslation();
  const [updatingTaskId, setUpdatingTaskId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!caseData) return null;

  const tasks: any[] = Array.isArray(caseData.checklist_tasks) && caseData.checklist_tasks.length > 0
    ? caseData.checklist_tasks
    : [];

  const completedCount = tasks.filter((t: any) => t.status === 'Completed').length;
  const inProgressCount = tasks.filter((t: any) => t.status === 'In Progress').length;
  const pendingCount = tasks.filter((t: any) => t.status === 'Pending').length;
  const completionPercentage = tasks.length > 0 ? Math.round((completedCount / tasks.length) * 100) : 0;

  const handleStatusChange = async (taskId: string, newStatus: string) => {
    setUpdatingTaskId(taskId);
    setError(null);

    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`/api/cases/${caseData.id}/checklist/${taskId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Accept-Language': currentLang(), Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          status: newStatus
        })
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({ detail: t('checklist.failedToUpdateTask') }));
        throw new Error(errorText(errData.detail, t('checklist.failedToUpdateTask')));
      }

      const data = await res.json();
      onChecklistUpdated(data.case);
    } catch (err: any) {
      setError(err.message || t('checklist.errorUpdatingTaskStatus'));
    } finally {
      setUpdatingTaskId(null);
    }
  };

  return (
    <div className="bg-cardBg border border-shieldBorder rounded-xl shadow-card p-5 space-y-5">
      {/* Header and Progress Bar */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-secondaryBg text-electricCyan">
              <CheckSquare className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-primaryText">
                {t('checklist.formalIncidentInvestigationChecklist')}
              </h3>
              <p className="text-xs text-secondaryText">
                {t('checklist.12StageMandatoryForensicInquirySteps')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Badge variant="cyan">{t('checklist.ofCompleted', { completedCount, count: tasks.length })}</Badge>
            <span className="text-sm font-extrabold text-electricCyan font-mono">
              {completionPercentage}%
            </span>
          </div>
        </div>

        {/* Dynamic Progress Bar */}
        <div className="w-full bg-secondaryBg h-2.5 rounded-full overflow-hidden border border-shieldBorder/40">
          <div 
            className="bg-electricCyan h-full rounded-full transition-all duration-300"
            style={{ width: `${completionPercentage}%` }}
          />
        </div>

        {/* Quick Task Tally */}
        <div className="flex items-center gap-4 text-xs text-secondaryText pt-1 font-medium">
          <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="w-3.5 h-3.5" />{' '}{t('checklist.completed', { completedCount })}
          </span>
          <span className="flex items-center gap-1 text-blue-600 dark:text-blue-400">
            <CircleDot className="w-3.5 h-3.5" />{' '}{t('checklist.inProgress', { inProgressCount })}
          </span>
          <span className="flex items-center gap-1 text-secondaryText">
            <Clock className="w-3.5 h-3.5" />{' '}{t('checklist.pending', { pendingCount })}
          </span>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-statusRedBg border border-statusRedBorder text-xs text-shieldCritical flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}

      {/* 12 Tasks Interactive Table / List */}
      <div className="divide-y divide-shieldBorder/60 border border-shieldBorder rounded-lg overflow-hidden">
        {tasks.map((task: any, idx: number) => {
          const isCompleted = task.status === 'Completed';
          const isInProgress = task.status === 'In Progress';

          return (
            <div 
              key={task.id || idx}
              className={`p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 transition-colors ${
                isCompleted 
                  ? 'bg-secondaryBg/20' 
                  : isInProgress 
                  ? 'bg-blue-500/5' 
                  : 'bg-cardBg hover:bg-secondaryBg/10'
              }`}
            >
              <div className="flex items-start gap-3">
                <div className={`mt-0.5 shrink-0 font-mono text-xs font-bold w-6 h-6 rounded flex items-center justify-center border ${
                  isCompleted 
                    ? 'bg-emerald-500 text-white border-emerald-600' 
                    : isInProgress 
                    ? 'bg-blue-500 text-white border-blue-600' 
                    : 'bg-secondaryBg text-secondaryText border-shieldBorder'
                }`}>
                  {idx + 1}
                </div>

                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className={`text-xs font-bold ${isCompleted ? 'text-primaryText line-through opacity-85' : 'text-primaryText'}`}>
                      {task.title}
                    </span>
                    {isCompleted && (
                      <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider flex items-center gap-0.5">
                        <CheckCircle2 className="w-3 h-3" />{' '}{t('checklist.done')}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-secondaryText leading-relaxed">
                    {task.description}
                  </p>

                  {/* Completed Attribution & Timestamp */}
                  {isCompleted && task.completed_by && (
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-secondaryText pt-1 font-mono">
                      <span className="flex items-center gap-1">
                        <User className="w-3 h-3 text-electricCyan" /> {task.completed_by}
                      </span>
                      {task.completed_at && (
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-secondaryText" /> {new Date(task.completed_at).toLocaleString(dateLocale())}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* State Selector Buttons */}
              <div className="flex items-center gap-1.5 shrink-0 self-end md:self-center">
                <select
                  value={task.status || t('common.pending')}
                  disabled={updatingTaskId === task.id}
                  onChange={(e) => handleStatusChange(task.id, e.target.value)}
                  className={`text-xs font-semibold px-2.5 py-1.5 rounded-lg border focus:outline-none focus:ring-1 focus:ring-electricCyan cursor-pointer transition ${
                    isCompleted 
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40' 
                      : isInProgress 
                      ? 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/40' 
                      : 'bg-inputBg text-secondaryText border-shieldBorder hover:text-primaryText'
                  }`}
                >
                  <option value="Pending">{t('common.pending')}</option>
                  <option value="In Progress">{t('common.inProgress')}</option>
                  <option value="Completed">{t('common.completed')}</option>
                </select>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
