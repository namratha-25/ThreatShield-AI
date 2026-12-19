import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { 
  Clock, 
  Calendar, 
  User, 
  Filter
} from 'lucide-react';
import { Case } from '../../types';
import { Card } from '../ui/Card';
import { SimulatedBadge } from '../ui/SimulatedBadge';
import { Badge } from '../ui/Badge';
import { useLabel, dateLocale } from '../../i18n';

interface TimelineEvent {
  id: string;
  timestamp: string;
  phase: 'Intake' | 'Evidence' | 'Analysis' | 'Containment' | 'Command' | 'Reporting';
  title: string;
  description: string;
  actor: string;
  simulated: boolean;
}

export const InvestigationTimelineView: React.FC<{ caseData: Case }> = ({ caseData }) => {
  const label = useLabel();
  const { t } = useTranslation();
  const [phaseFilter, setPhaseFilter] = useState<string>('all');

  // Only the registration comes from the case. The rest shows how an investigation can run.
  const baseDate = caseData.created_at ? new Date(caseData.created_at) : new Date();

  const defaultEvents: TimelineEvent[] = [
    {
      id: 'evt-01',
      timestamp: new Date(baseDate.getTime() - 86400000 * 2).toISOString(),
      phase: 'Intake',
      title: t('tline.incidentHappens'),
      description: t('tline.theVictimIsContactedByThe'),
      actor: 'Victim',
      simulated: true
    },
    {
      id: 'evt-02',
      timestamp: baseDate.toISOString(),
      phase: 'Intake',
      title: t('tline.caseRegistered'),
      description: t('tline.caseWasRegisteredInThreatshieldSeverity', { case_number: caseData.case_number, severity: label(caseData.severity), category: label(caseData.category || 'not recorded') }),
      actor: 'ThreatShield',
      simulated: false
    },
    {
      id: 'evt-03',
      timestamp: new Date(baseDate.getTime() + 3600000 * 2).toISOString(),
      phase: 'Command',
      title: t('tline.caseAssigned'),
      description: t('tline.aSupervisorAssignsTheCaseTo'),
      actor: 'Supervisor',
      simulated: true
    },
    {
      id: 'evt-04',
      timestamp: new Date(baseDate.getTime() + 3600000 * 5).toISOString(),
      phase: 'Evidence',
      title: t('tline.evidenceAddedAndHashed'),
      description: t('tline.evidenceIsCopiedAndItsSha'),
      actor: 'Investigator',
      simulated: true
    },
    {
      id: 'evt-05',
      timestamp: new Date(baseDate.getTime() + 3600000 * 12).toISOString(),
      phase: 'Analysis',
      title: t('tline.suspectDetailsResearched'),
      description: t('tline.theInvestigatorLooksUpTheSuspect'),
      actor: 'Investigator',
      simulated: true
    },
    {
      id: 'evt-06',
      timestamp: new Date(baseDate.getTime() + 3600000 * 24).toISOString(),
      phase: 'Analysis',
      title: t('tline.attackPathDrawnUp'),
      description: t('tline.theStepsOfTheAttackAre'),
      actor: 'Investigator',
      simulated: true
    },
    {
      id: 'evt-07',
      timestamp: new Date(baseDate.getTime() + 3600000 * 30).toISOString(),
      phase: 'Containment',
      title: t('tline.containmentRequested'),
      description: t('tline.theTeamAsksForLinksTo'),
      actor: t('tline.socTeam'),
      simulated: true
    },
    {
      id: 'evt-08',
      timestamp: new Date(baseDate.getTime() + 3600000 * 48).toISOString(),
      phase: 'Reporting',
      title: t('tline.reportPrepared'),
      description: t('tline.theInvestigatorPreparesTheCaseReport'),
      actor: 'Investigator',
      simulated: true
    }
  ];

  const events = defaultEvents;

  const filteredEvents = phaseFilter === 'all'
    ? events
    : events.filter(e => e.phase.toLowerCase() === phaseFilter.toLowerCase());

  const getPhaseColor = (phase: string) => {
    switch (phase) {
      case 'Intake': return 'bg-[#E8EFE5] text-[#1B3322] border-[#CFD8CC]';
      case 'Evidence': return 'bg-[#F5F3FF] text-[#7C3AED] border-[#D4CAE4]';
      case 'Analysis': return 'bg-[#FEF8EC] text-[#8A5609] border-[#F4D59E]';
      case 'Containment': return 'bg-[#FDF2F2] text-[#8C2424] border-[#F3BCBC]';
      case 'Command': return 'bg-[#EBF0E7] text-[#1B3322] border-[#B8C4B0]';
      case 'Reporting': return 'bg-[#EDF6EF] text-[#1E5E2E] border-[#B7DDBF]';
      default: return 'bg-secondaryBg text-primaryText border-shieldBorder';
    }
  };

  return (
    <div className="space-y-6">
      
      {/* Header & Filter Controls */}
      <div className="p-5 rounded-2xl bg-cardBg border border-shieldBorder shadow-card flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-2xl bg-[#DCE5D4] dark:bg-[#27372C] text-forestGreen border border-[#B8C4B0] dark:border-[#3D4E43] shadow-sm">
            <Clock className="w-6 h-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-extrabold text-forestGreen tracking-tight">
                {t('tline.exampleInvestigationTimeline')}
              </h3>
              <Badge variant="cyan" className="font-mono text-[10px]">
                {t('tline.events', { count: filteredEvents.length })}
              </Badge>
              <SimulatedBadge />
            </div>
            <p className="text-xs text-secondaryText mt-0.5">
              {t('tline.showsHowAnInvestigationCanRun')}
            </p>
          </div>
        </div>

        {/* Phase Filter Buttons */}
        <div className="flex flex-wrap items-center gap-1.5 self-start md:self-auto">
          <Filter className="w-3.5 h-3.5 text-secondaryText mr-1" />
          {['all', 'Intake', 'Evidence', 'Analysis', 'Containment', 'Command', 'Reporting'].map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPhaseFilter(p)}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                phaseFilter === p
                  ? 'bg-[#3D5A45] text-white shadow-xs'
                  : 'bg-secondaryBg text-secondaryText hover:text-primaryText border border-shieldBorder'
              }`}
            >
              {p === 'all' ? t('tline.allPhases') : label(p)}
            </button>
          ))}
        </div>
      </div>

      {/* Timeline Stream */}
      <div className="relative pl-6 sm:pl-8 space-y-6 before:absolute before:left-3 sm:before:left-4 before:top-3 before:bottom-3 before:w-0.5 before:bg-shieldBorder">
        {filteredEvents.map((evt) => (
          <div key={evt.id} className="relative group">
            {/* Dot marker */}
            <div className="absolute -left-6 sm:-left-8 top-1.5 w-6 h-6 rounded-full bg-cardBg border-2 border-[#3D5A45] flex items-center justify-center shadow-xs">
              <div className="w-2 h-2 rounded-full bg-[#3D5A45]" />
            </div>

            {/* Event Card */}
            <Card className="p-4 sm:p-5 bg-cardBg border border-shieldBorder hover:border-[#3D5A45]/50 shadow-card transition rounded-2xl">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-shieldBorder/60 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${getPhaseColor(evt.phase)}`}>
                    {label(evt.phase)}
                  </span>
                  <span className="font-bold text-forestGreen text-sm">
                    {evt.title}
                  </span>
                  {evt.simulated && <SimulatedBadge />}
                </div>
                <div className="flex items-center gap-3 text-secondaryText font-mono text-[11px]">
                  <span className="flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-secondaryText" />
                    {new Date(evt.timestamp).toLocaleString(dateLocale())}{evt.simulated && t('tline.example')}
                  </span>
                  <span className="flex items-center gap-1">
                    <User className="w-3.5 h-3.5 text-secondaryText" />
                    {label(evt.actor)}
                  </span>
                </div>
              </div>

              <p className="text-xs text-primaryText mt-3 leading-relaxed">
                {evt.description}
              </p>
            </Card>
          </div>
        ))}
      </div>
    </div>
  );
};
