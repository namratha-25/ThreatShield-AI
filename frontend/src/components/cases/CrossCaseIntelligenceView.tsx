import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Network, Share2 } from 'lucide-react';

import { apiRequest } from '../../api/client';
import { Badge } from '../ui/Badge';
import { useLabel } from '../../i18n';

type EntityType = 'phone' | 'upi_id' | 'url' | 'file_hash';

interface GraphNode {
  id: string;
  label: string;
  type: EntityType | 'case';
  title?: string;
}

interface GraphEdge {
  source: string; // entity
  target: string; // case
  found_in: string[];
}

interface LinkAnalysis {
  case_number: string | null;
  total_shared_entities: number;
  graph: { nodes: GraphNode[]; edges: GraphEdge[] };
  correlations: { type: EntityType; value: string; linked_cases: string[] }[];
}

const TYPE_NAMES: Record<EntityType, string> = {
  phone: 'Phone', upi_id: 'UPI ID', url: 'Link', file_hash: 'Same file',
};
const FILTERS = ['all', 'phone', 'upi_id', 'url', 'file_hash'] as const;

const WIDTH = 640;
const ROW = 56;
const short = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

function Graph({ nodes, edges, selected, onSelect }: {
  nodes: GraphNode[]; edges: GraphEdge[]; selected: string | null; onSelect: (id: string) => void;
}) {
  const label = useLabel();
  const { t } = useTranslation();
  const cases = nodes.filter(n => n.type === 'case');
  const entities = nodes.filter(n => n.type !== 'case');
  const height = Math.max(cases.length, entities.length) * ROW + 16;
  const place = (list: GraphNode[], x: number) =>
    list.map((n, i) => [n.id, { x, y: (height / (list.length + 1)) * (i + 1) }] as const);
  const at = new Map([...place(cases, 110), ...place(entities, WIDTH - 150)]);

  return (
    <div className="overflow-auto max-h-[32rem] rounded-lg bg-secondaryBg/40 border border-shieldBorder">
      <svg width="100%" viewBox={`0 0 ${WIDTH} ${height}`} className="min-w-[560px]" role="group" aria-label={t('cross.casesOnTheLeftWhatThey')}>
        {edges.map(e => {
          const from = at.get(e.target), to = at.get(e.source);
          if (!from || !to) return null;
          const active = selected === e.source || selected === e.target;
          return <line key={`${e.source} ${e.target}`} x1={from.x} y1={from.y} x2={to.x} y2={to.y}
            stroke="#526D50" strokeWidth={active ? 3 : 1.5} opacity={selected && !active ? 0.25 : 1} />;
        })}
        {nodes.map(n => {
          const p = at.get(n.id)!;
          const isCase = n.type === 'case';
          const half = isCase ? 80 : 130;
          return (
            <g key={n.id} transform={`translate(${p.x}, ${p.y})`} className="cursor-pointer" role="button" tabIndex={0}
              aria-pressed={selected === n.id}
              aria-label={`${n.type === 'case' ? t('cross.case') : TYPE_NAMES[n.type]} ${n.label}`}
              onClick={() => onSelect(n.id)}
              onKeyDown={ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); onSelect(n.id); } }}>
              <rect x={-half} y={-19} width={half * 2} height={38} rx={8} strokeWidth={selected === n.id ? 3 : 1.5}
                stroke="#526D50" fill={isCase ? '#344C38' : '#DCE5D4'} />
              <text textAnchor="middle" dy={isCase ? 4 : -3} fontSize={isCase ? 12 : 10} fontWeight="bold" fill={isCase ? '#FFFFFF' : '#3D5A45'}>
                {n.type === 'case' ? short(n.label, 22) : label(TYPE_NAMES[n.type])}
              </text>
              {!isCase && <text textAnchor="middle" dy={11} fontSize={12} fontWeight="600" fill="#26392D">{short(n.label, 34)}</text>}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export const CrossCaseIntelligenceView: React.FC<{ activeCaseId?: string }> = ({ activeCaseId }) => {
  const label = useLabel();
  const { t } = useTranslation();
  const [data, setData] = useState<LinkAnalysis | null>(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('all');
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    setData(null);
    setError('');
    setSelected(null);
    const query = activeCaseId ? `?case_id=${encodeURIComponent(activeCaseId)}` : '';
    apiRequest<LinkAnalysis>(`/intelligence/correlations${query}`)
      .then(answer => { if (current) setData(answer); })
      .catch(err => { if (current) setError(err instanceof Error ? err.message : t('cross.theLinksCouldNotBeLoaded')); });
    return () => { current = false; };
  }, [activeCaseId]);

  if (error) {
    return <p role="alert" className="rounded-lg border border-statusRedBorder bg-statusRedBg text-statusRedText p-4 text-sm">{error}</p>;
  }
  if (!data) {
    return (
      <div className="p-8 text-center bg-cardBg border border-shieldBorder rounded-xl space-y-3" role="status">
        <div className="w-8 h-8 mx-auto border-2 border-electricCyan/30 border-t-electricCyan rounded-full animate-spin" />
        <p className="text-sm text-secondaryText">{t('cross.lookingForLinksBetweenCases')}</p>
      </div>
    );
  }

  const correlations = data.correlations.filter(c => filter === 'all' || c.type === filter);
  const shownEntities = new Set(correlations.map(c => `${c.type}:${c.value}`));
  const edges = data.graph.edges.filter(e => shownEntities.has(e.source));
  const shownCases = new Set(edges.map(e => e.target));
  const nodes = data.graph.nodes.filter(n => shownEntities.has(n.id) || shownCases.has(n.id));
  const node = nodes.find(n => n.id === selected);
  const labels = new Map(data.graph.nodes.map(n => [n.id, n.label]));

  return (
    <div className="space-y-6">
      <div className="p-5 rounded-xl bg-cardBg border border-shieldBorder shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-lg bg-electricCyan/10 border border-electricCyan/20 text-electricCyan">
            <Network className="w-6 h-6" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-base font-bold text-primaryText">{t('cross.crossCaseLinks')}</h3>
            <p className="text-sm text-secondaryText mt-0.5">
              {data.case_number
                ? t('cross.itemSInAlsoAppearIn', { total_shared_entities: data.total_shared_entities, case_number: data.case_number })
                : t('cross.itemSAppearInMoreThan', { total_shared_entities: data.total_shared_entities })}
              {data.total_shared_entities > data.correlations.length && t('cross.theMostSharedAreShown', { count: data.correlations.length })}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap" role="group" aria-label={t('cross.filterByType')}>
          {FILTERS.map(type => (
            <button key={type} type="button" aria-pressed={filter === type} onClick={() => { setFilter(type); setSelected(null); }}
              className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition ${
                filter === type
                  ? 'bg-[#344C38] dark:bg-[#415746] text-white'
                  : 'bg-secondaryBg text-secondaryText hover:text-primaryText border border-shieldBorder'
              }`}>
              {type === 'all' ? t('cross.all') : label(TYPE_NAMES[type])}
            </button>
          ))}
        </div>
      </div>

      {correlations.length === 0 ? (
        <p className="p-8 text-center bg-cardBg border border-shieldBorder rounded-xl text-sm text-secondaryText">
          {filter === 'all'
            ? t('cross.noSharedPhoneNumbersUpiIds')
            : t('cross.noSharedItemsOfTypeWere', { filter: label(TYPE_NAMES[filter]) })}
        </p>
      ) : (
        <>
          <div className="bg-cardBg border border-shieldBorder rounded-xl p-5 shadow-sm space-y-3">
            <div className="flex items-center gap-2">
              <Share2 className="w-4 h-4 text-electricCyan" aria-hidden="true" />
              <h4 className="text-sm font-bold text-primaryText">{t('cross.linkGraph')}</h4>
            </div>
            <Graph nodes={nodes} edges={edges} selected={selected} onSelect={id => setSelected(id === selected ? null : id)} />
            <div aria-live="polite">
              {node && (
                <div className="p-3 rounded-lg bg-secondaryBg border border-shieldBorder text-sm text-primaryText space-y-1">
                  <p className="font-semibold break-all">{node.label}{node.title && ` – ${node.title}`}</p>
                  <ul className="text-secondaryText space-y-0.5">
                    {edges.filter(e => e.source === node.id || e.target === node.id).map(e => (
                      <li key={`${e.source} ${e.target}`} className="break-all">
                        {t('cross.foundIn', { source: labels.get(e.source === node.id ? e.target : e.source), found_in: e.found_in.join(', ') })}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
            <p className="text-xs text-secondaryText">{t('cross.aSharedItemIsALead')}</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {correlations.map(c => (
              <div key={`${c.type}:${c.value}`} className="bg-cardBg border border-shieldBorder rounded-xl p-4 shadow-sm space-y-2">
                <Badge variant="cyan">{label(TYPE_NAMES[c.type])}</Badge>
                <p className="text-sm font-bold text-primaryText font-mono break-all">{c.value}</p>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs text-secondaryText">{t('cross.inCases', { count: c.linked_cases.length })}</span>
                  {c.linked_cases.map(number => (
                    <span key={number} className="text-xs font-mono font-semibold px-1.5 py-0.5 rounded bg-secondaryBg text-primaryText border border-shieldBorder">{number}</span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};
