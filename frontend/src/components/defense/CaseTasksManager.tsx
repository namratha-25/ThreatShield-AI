import React, { useState, useEffect } from 'react';
import { 
  CheckCircle2, 
  Circle, 
  Plus, 
  User, 
  Calendar, 
  AlertCircle, 
  Trash2, 
  RefreshCw, 
  CheckSquare
} from 'lucide-react';
import { CaseTask } from '../../types';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { errorText } from '../../api/client';

interface CaseTasksManagerProps {
  caseId: string;
  assignedInvestigatorName?: string;
  onTasksChanged?: () => void;
}

export const CaseTasksManager: React.FC<CaseTasksManagerProps> = ({
  caseId,
  assignedInvestigatorName = 'Chief Investigator Alex Mercer',
  onTasksChanged
}) => {
  const [tasks, setTasks] = useState<CaseTask[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState<boolean>(false);

  // New task form fields
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [assigneeName, setAssigneeName] = useState(assignedInvestigatorName);
  const [priority, setPriority] = useState('high');
  const [dueDate, setDueDate] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Completion note modal
  const [completingTaskId, setCompletingTaskId] = useState<string | null>(null);
  const [completionNotes, setCompletionNotes] = useState('');

  useEffect(() => {
    fetchTasks();
  }, [caseId]);

  const fetchTasks = async () => {
    setIsLoading(true);
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('threatshield_token');
      const res = await fetch(`/api/cases/${caseId}/tasks`, {
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) }
      });
      if (res.ok) {
        const data = await res.json();
        setTasks(data.tasks || []);
      }
    } catch (err) {
      console.error('Failed to load case tasks:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Task title is required.');
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const token = localStorage.getItem('token') || localStorage.getItem('threatshield_token');
      const res = await fetch(`/api/cases/${caseId}/tasks`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim() || undefined,
          assigned_to_name: assigneeName.trim() || assignedInvestigatorName,
          priority,
          due_date: dueDate || undefined
        })
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({ detail: 'Failed to create task' }));
        throw new Error(errorText(errData.detail, 'Failed to create task'));
      }

      setTitle('');
      setDescription('');
      setDueDate('');
      setIsCreateModalOpen(false);
      await fetchTasks();
      if (onTasksChanged) onTasksChanged();
    } catch (err: any) {
      setError(err.message || 'Error creating task');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStatusChange = async (taskId: string, newStatus: 'Pending' | 'In Progress' | 'Completed', notes?: string) => {
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('threatshield_token');
      const res = await fetch(`/api/cases/${caseId}/tasks/${taskId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          status: newStatus,
          completion_notes: notes || undefined
        })
      });

      if (res.ok) {
        await fetchTasks();
        if (onTasksChanged) onTasksChanged();
      }
    } catch (err) {
      console.error('Failed to update task status:', err);
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    if (!window.confirm('Delete this investigation task?')) return;
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('threatshield_token');
      const res = await fetch(`/api/cases/${caseId}/tasks/${taskId}`, {
        method: 'DELETE',
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) }
      });
      if (res.ok) {
        await fetchTasks();
        if (onTasksChanged) onTasksChanged();
      }
    } catch (err) {
      console.error('Failed to delete task:', err);
    }
  };

  const submitCompleteWithNotes = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!completingTaskId) return;
    await handleStatusChange(completingTaskId, 'Completed', completionNotes.trim());
    setCompletingTaskId(null);
    setCompletionNotes('');
  };

  const completedCount = tasks.filter(t => t.status === 'Completed').length;

  return (
    <div className="space-y-6">
      {/* Header with metrics and Add Task */}
      <div className="p-5 rounded-2xl bg-cardBg border border-shieldBorder shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <CheckSquare className="w-5 h-5 text-electricCyan" />
            <h3 className="text-sm font-bold text-primaryText uppercase tracking-wider">
              Investigation Tasks & Follow-up Directives
            </h3>
          </div>
          <p className="text-xs text-secondaryText">
            Track operational assignments, subpoenas, forensic acquisitions, and statutory deadlines
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right">
            <span className="text-[10px] text-secondaryText uppercase tracking-wider font-semibold">Progress</span>
            <div className="font-mono text-xs font-bold text-primaryText">
              {completedCount} / {tasks.length} Completed
            </div>
          </div>
          <Button
            size="sm"
            variant="primary"
            onClick={() => setIsCreateModalOpen(true)}
            className="text-xs font-semibold flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Add Task
          </Button>
        </div>
      </div>

      {/* Task List */}
      <div className="p-5 rounded-2xl bg-cardBg border border-shieldBorder shadow-card">
        {isLoading ? (
          <div className="py-12 text-center text-secondaryText text-xs">
            <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-electricCyan" />
            Loading tasks...
          </div>
        ) : tasks.length === 0 ? (
          <div className="py-12 text-center text-secondaryText text-xs border border-dashed border-shieldBorder/70 rounded-xl p-8">
            <CheckCircle2 className="w-10 h-10 mx-auto mb-2 opacity-30 text-shieldSuccess" />
            <p className="font-semibold text-primaryText mb-1">No active tasks</p>
            <p className="text-secondaryText">Create action items for evidence collection, interviews, or bank notices.</p>
          </div>
        ) : (
          <div className="divide-y divide-shieldBorder/40">
            {tasks.map((task) => {
              const isCompleted = task.status === 'Completed';
              const isInProgress = task.status === 'In Progress';

              return (
                <div key={task.id} className="py-3.5 first:pt-0 last:pb-0 flex items-start gap-3 hover:bg-secondaryBg/20 p-2 rounded-xl transition">
                  <button
                    type="button"
                    onClick={() => {
                      if (isCompleted) {
                        handleStatusChange(task.id, 'Pending');
                      } else {
                        setCompletingTaskId(task.id);
                      }
                    }}
                    className="mt-0.5 text-secondaryText hover:text-electricCyan transition shrink-0"
                    title={isCompleted ? 'Reopen task' : 'Mark as Completed'}
                  >
                    {isCompleted ? (
                      <CheckCircle2 className="w-5 h-5 text-shieldSuccess fill-statusGreenBg" />
                    ) : isInProgress ? (
                      <Circle className="w-5 h-5 text-statusYellowText fill-statusYellowBg" />
                    ) : (
                      <Circle className="w-5 h-5" />
                    )}
                  </button>

                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                      <h4 className={`text-xs font-semibold ${isCompleted ? 'line-through text-secondaryText' : 'text-primaryText'}`}>
                        {task.title}
                      </h4>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {/* Status Switcher */}
                        <select
                          value={task.status}
                          onChange={(e) => {
                            const val = e.target.value as 'Pending' | 'In Progress' | 'Completed';
                            if (val === 'Completed') {
                              setCompletingTaskId(task.id);
                            } else {
                              handleStatusChange(task.id, val);
                            }
                          }}
                          className={`text-[10px] font-bold uppercase rounded px-2 py-0.5 border ${
                            isCompleted
                              ? 'bg-statusGreenBg text-statusGreenText border-statusGreenBorder'
                              : isInProgress
                              ? 'bg-statusYellowBg text-statusYellowText border-statusYellowBorder'
                              : 'bg-secondaryBg text-secondaryText border-shieldBorder'
                          }`}
                        >
                          <option value="Pending">Pending</option>
                          <option value="In Progress">In Progress</option>
                          <option value="Completed">Completed</option>
                        </select>

                        <Badge
                          variant={task.priority === 'critical' || task.priority === 'high' ? 'critical' : 'neutral'}
                          className="text-[9px] py-0 px-1.5"
                        >
                          {task.priority}
                        </Badge>
                      </div>
                    </div>

                    {task.description && (
                      <p className="text-[11px] text-secondaryText leading-relaxed mb-2 font-normal">
                        {task.description}
                      </p>
                    )}

                    {task.completion_notes && (
                      <div className="mb-2 p-2 rounded bg-statusGreenBg/50 border border-statusGreenBorder/50 text-[11px] text-statusGreenText">
                        <span className="font-semibold">Completion Note:</span> {task.completion_notes}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-3 text-[10px] text-secondaryText font-mono">
                      {task.assigned_to_name && (
                        <span className="flex items-center gap-1">
                          <User className="w-3 h-3 text-electricCyan" /> {task.assigned_to_name}
                        </span>
                      )}
                      {task.due_date && (
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-statusYellowText" /> Due: {task.due_date}
                        </span>
                      )}
                      {task.created_by_name && (
                        <span>Assigned by {task.created_by_name}</span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDeleteTask(task.id)}
                    className="p-1 rounded text-secondaryText hover:text-statusRedText opacity-60 hover:opacity-100 transition"
                    title="Delete task"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Create Task Modal */}
      {isCreateModalOpen && (
        <Modal
          isOpen={isCreateModalOpen}
          onClose={() => setIsCreateModalOpen(false)}
          title="Create Investigation Task"
        >
          <form onSubmit={handleCreateTask} className="space-y-4">
            {error && (
              <div className="p-3 rounded-lg bg-statusRedBg border border-statusRedBorder text-xs text-statusRedText flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-primaryText mb-1">
                Task Title <span className="text-shieldCritical">*</span>
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Subpoena Beneficiary Bank KYC Records"
                className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-primaryText mb-1">Description / Instructions</label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Specific evidentiary objectives, required legal forms, or forensic commands..."
                rows={3}
                className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan resize-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-primaryText mb-1">Assignee</label>
                <input
                  type="text"
                  value={assigneeName}
                  onChange={(e) => setAssigneeName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-primaryText mb-1">Priority</label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="critical">Critical</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-primaryText mb-1">Due Date</label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-shieldBorder">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setIsCreateModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                isLoading={isSubmitting}
              >
                Save Task
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Completion Notes Modal */}
      {completingTaskId && (
        <Modal
          isOpen={!!completingTaskId}
          onClose={() => setCompletingTaskId(null)}
          title="Complete Task & Record Custody Notes"
        >
          <form onSubmit={submitCompleteWithNotes} className="space-y-4">
            <p className="text-xs text-secondaryText leading-relaxed">
              Record completion notes and findings for audit trail verification.
            </p>
            <textarea
              value={completionNotes}
              onChange={(e) => setCompletionNotes(e.target.value)}
              placeholder="e.g., Bank KYC returned: Beneficiary confirmed as mule account operated by suspect syndicate."
              rows={4}
              className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan resize-none"
              required
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setCompletingTaskId(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
              >
                Complete Task
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
