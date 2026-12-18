import React, { useState, useEffect } from 'react';
import { Network, Share2 } from 'lucide-react';
import { Badge } from '../ui/Badge';

interface Node {
  id: string;
  label: string;
  type: string;
  severity?: string;
  confidence?: number;
}

interface Edge {
  source: string;
  target: string;
  relation: string;
}

interface Correlation {
  ioc_type: string;
  indicator: string;
  confidence_score: number;
  syndicate_cluster: string;
  linked_cases: string[];
  summary: string;
}

export const CrossCaseIntelligenceView: React.FC<{ activeCaseId?: string }> = ({ activeCaseId }) => {
  const [data, setData] = useState<{ graph: { nodes: Node[]; edges: Edge[] }; correlations: Correlation[] } | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedNode, setSelectedNode] = useState<Node | null>(null);
  const [filterType, setFilterType] = useState<string>('all');

  useEffect(() => {
    const fetchCorrelations = async () => {
      try {
        const token = localStorage.getItem('token');
        const res = await fetch('/api/intelligence/correlations', {
          headers: token ? { Authorization: `Bearer ${token}` } : {}
        });
        if (res.ok) {
          const json = await res.json();
          setData(json);
        }
      } catch (err) {
        console.error('Failed to load correlations', err);
      } finally {
        setIsLoading(false);
      }
    };

    fetchCorrelations();
  }, [activeCaseId]);

  if (isLoading) {
    return (
      <div className="p-8 text-center bg-cardBg border border-shieldBorder rounded-xl space-y-3">
        <div className="w-8 h-8 mx-auto border-2 border-electricCyan/30 border-t-electricCyan rounded-full animate-spin" />
        <p className="text-xs text-secondaryText font-medium">Computing multi-tenant IOC correlations across regional crime registries...</p>
      </div>
    );
  }

  const correlations = data?.correlations || [];
  const nodeCount = data?.graph?.nodes?.length || 0;
  const edgeCount = data?.graph?.edges?.length || 0;

  const filteredCorrelations = filterType === 'all'
    ? correlations
    : correlations.filter(c => c.ioc_type.toLowerCase() === filterType.toLowerCase());

  return (
    <div className="space-y-6">
      
      {/* Top Banner */}
      <div className="p-5 rounded-xl bg-gradient-to-r from-secondaryBg/80 to-cardBg border border-shieldBorder shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-lg bg-electricCyan/10 border border-electricCyan/20 text-electricCyan">
            <Network className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold text-primaryText">Cross-Case Intelligence Network</h3>
              <Badge variant="cyan">Syndicate Detected</Badge>
            </div>
            <p className="text-xs text-secondaryText mt-0.5">
              Correlates shared UPI VPAs, C2 IP addresses, file hashes, and fraud domains across active investigations ({nodeCount} entities, {edgeCount} linkages mapped)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-secondaryText">Filter:</span>
          {['all', 'vpa', 'ip', 'domain'].map((t) => (
            <button
              key={t}
              onClick={() => setFilterType(t)}
              className={`px-2.5 py-1 text-xs font-semibold rounded-lg capitalize transition ${
                filterType === t
                  ? 'bg-electricCyan text-white shadow-xs'
                  : 'bg-secondaryBg text-secondaryText hover:text-primaryText border border-shieldBorder'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {/* Visual Relationship Graph (Canvas / SVG Visualization) */}
      <div className="bg-cardBg border border-shieldBorder rounded-xl p-5 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Share2 className="w-4 h-4 text-electricCyan" />
            <h4 className="text-sm font-bold text-primaryText">Relationship Topology Graph</h4>
          </div>
          <span className="text-[11px] text-secondaryText">Interactive node inspection</span>
        </div>

        {/* SVG Graph View */}
        <div className="relative w-full h-72 rounded-lg bg-secondaryBg/40 border border-shieldBorder overflow-hidden flex items-center justify-center p-4">
          <svg className="w-full h-full" viewBox="0 0 600 240">
            {/* Draw Relationship Lines */}
            <line x1="120" y1="120" x2="300" y2="60" stroke="var(--color-shieldBorder, #D5DCCF)" strokeWidth="2" strokeDasharray="4" />
            <line x1="120" y1="120" x2="300" y2="120" stroke="var(--color-shieldBorder, #D5DCCF)" strokeWidth="2" />
            <line x1="120" y1="120" x2="300" y2="180" stroke="var(--color-shieldBorder, #D5DCCF)" strokeWidth="2" strokeDasharray="4" />
            <line x1="480" y1="120" x2="300" y2="60" stroke="var(--color-shieldBorder, #D5DCCF)" strokeWidth="2" />
            <line x1="480" y1="120" x2="300" y2="120" stroke="var(--color-shieldBorder, #D5DCCF)" strokeWidth="2" />

            {/* Left Case Node: CAS-2026-7820 */}
            <g transform="translate(120, 120)" className="cursor-pointer" onClick={() => setSelectedNode({ id: 'CAS-2026-7820', label: 'Operation Apex Phish (CAS-2026-7820)', type: 'case' })}>
              <circle r="28" fill="#526D50" className="hover:opacity-90 transition-opacity" />
              <text textAnchor="middle" dy="4" fill="#FFFFFF" fontSize="10" fontWeight="bold">CAS-7820</text>
              <text textAnchor="middle" dy="42" fill="var(--color-primaryText, #26392D)" fontSize="10" fontWeight="bold">Operation Apex</text>
            </g>

            {/* Middle Shared IOC 1: VPA quickrefunder99@okaxis */}
            <g transform="translate(300, 60)" className="cursor-pointer" onClick={() => setSelectedNode({ id: 'quickrefunder99@okaxis', label: 'UPI VPA: quickrefunder99@okaxis', type: 'vpa', confidence: 0.96 })}>
              <rect x="-65" y="-16" width="130" height="32" rx="8" fill="#DCE5D4" stroke="#526D50" strokeWidth="1.5" />
              <text textAnchor="middle" dy="4" fill="#26392D" fontSize="10" fontWeight="600">VPA: quickrefunder99</text>
              <text textAnchor="middle" dy="28" fill="#526D50" fontSize="9" fontWeight="bold">96% Match</text>
            </g>

            {/* Middle Shared IOC 2: IP 198.51.100.24 */}
            <g transform="translate(300, 120)" className="cursor-pointer" onClick={() => setSelectedNode({ id: '198.51.100.24', label: 'C2 IP: 198.51.100.24', type: 'ip', confidence: 0.92 })}>
              <rect x="-55" y="-16" width="110" height="32" rx="8" fill="#DCE5D4" stroke="#526D50" strokeWidth="1.5" />
              <text textAnchor="middle" dy="4" fill="#26392D" fontSize="10" fontWeight="600">IP: 198.51.100.24</text>
              <text textAnchor="middle" dy="28" fill="#526D50" fontSize="9" fontWeight="bold">92% Match</text>
            </g>

            {/* Middle Shared IOC 3: Domain secure-apex-login.com */}
            <g transform="translate(300, 180)" className="cursor-pointer" onClick={() => setSelectedNode({ id: 'secure-apex-login.com', label: 'Domain: secure-apex-login.com', type: 'domain', confidence: 0.89 })}>
              <rect x="-65" y="-16" width="130" height="32" rx="8" fill="#DCE5D4" stroke="#526D50" strokeWidth="1.5" />
              <text textAnchor="middle" dy="4" fill="#26392D" fontSize="10" fontWeight="600">secure-apex-login.com</text>
              <text textAnchor="middle" dy="28" fill="#526D50" fontSize="9" fontWeight="bold">89% Match</text>
            </g>

            {/* Right Case Node: CAS-2026-9014 (ShadowVault) */}
            <g transform="translate(480, 120)" className="cursor-pointer" onClick={() => setSelectedNode({ id: 'CAS-2026-9014', label: 'Operation ShadowVault (CAS-2026-9014)', type: 'case' })}>
              <circle r="28" fill="#26392D" className="hover:opacity-90 transition-opacity" />
              <text textAnchor="middle" dy="4" fill="#FFFFFF" fontSize="10" fontWeight="bold">CAS-9014</text>
              <text textAnchor="middle" dy="42" fill="var(--color-primaryText, #26392D)" fontSize="10" fontWeight="bold">ShadowVault</text>
            </g>
          </svg>
        </div>

        {selectedNode && (
          <div className="p-3 rounded-lg bg-secondaryBg border border-shieldBorder flex items-center justify-between text-xs animate-fade-in">
            <div className="flex items-center gap-2">
              <span className="font-bold text-primaryText">Selected Entity:</span>
              <span className="font-mono text-electricCyan font-semibold">{selectedNode.label}</span>
              {selectedNode.confidence && (
                <Badge variant="cyan">{Math.round(selectedNode.confidence * 100)}% Link Confidence</Badge>
              )}
            </div>
            <button
              onClick={() => setSelectedNode(null)}
              className="text-[11px] text-secondaryText hover:text-primaryText underline"
            >
              Clear
            </button>
          </div>
        )}
      </div>

      {/* Syndicate Correlation Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {filteredCorrelations.map((c, i) => (
          <div key={i} className="bg-cardBg border border-shieldBorder rounded-xl p-4 shadow-sm space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-secondaryBg text-primaryText border border-shieldBorder">
                {c.ioc_type}
              </span>
              <Badge variant={c.confidence_score >= 0.9 ? 'cyan' : 'warning'}>
                {Math.round(c.confidence_score * 100)}% Correlation
              </Badge>
            </div>

            <div className="text-xs font-bold text-primaryText font-mono break-all">
              {c.indicator}
            </div>

            <p className="text-[11px] text-secondaryText leading-relaxed">
              {c.summary}
            </p>

            <div className="pt-2 border-t border-shieldBorder flex items-center justify-between text-[11px]">
              <span className="text-secondaryText font-medium">Syndicate Cluster:</span>
              <span className="font-semibold text-primaryText">{c.syndicate_cluster}</span>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap pt-1">
              <span className="text-[10px] text-secondaryText">Linked Cases:</span>
              {c.linked_cases.map((cs) => (
                <span key={cs} className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-secondaryBg text-electricCyan border border-shieldBorder">
                  {cs}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
