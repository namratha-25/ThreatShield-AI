// Live Scam Room: types and pure helpers. The screen's own texts are under "room" in src/i18n.
// Scenario content comes from the backend data file via /api/safety/scam-room/scenarios.

import type { TFunction } from 'i18next';

import type { Lang } from '../../i18n';

export type Action = 'pay' | 'reply' | 'block';
/** One text in every language. */
export type Multi = Record<Lang, string>;

export interface ScamMessage extends Multi { id: string }

export interface ScamFlag {
  id: string;
  message: string;
  phrase: Multi;
  why: Multi;
}

/** `loss` is money stolen; `amount` is money correctly sent in a genuine payment. */
export interface ScamOutcome { loss: number; amount?: number; reveal: Multi }

export interface Scenario {
  id: string;
  kind: 'scam' | 'genuine';
  title: Multi;
  setup: Multi;
  contact: { name: Multi; handle: string; known: boolean };
  notification: Multi;
  balance: number;
  messages: ScamMessage[];
  reply?: { text: Multi; follow_up: ScamMessage[] };
  flags: ScamFlag[];
  correct_actions: Action[];
  outcomes: Partial<Record<Action, ScamOutcome>>;
  action_labels?: Partial<Record<Action, Multi>>;
  good_signs?: Record<Lang, string[]>;
}

export interface LevelProgress {
  level: number;
  scenario_id: string;
  played: boolean;
  max_points: number;
  attempts: number;
  best_points: number;
  ever_correct: boolean;
}

export interface ScamRoomProgress {
  levels: LevelProgress[];
  total_levels: number;
  completed_levels: number;
  next_level: number;
  total_score: number;
  max_score: number;
}

export interface Grade {
  scenario_id: string;
  correct: boolean;
  final_action: Action;
  points: number;
  max_points: number;
  spotted_flags: string[];
  missed_flags: string[];
  loss: number;
  progress?: ScamRoomProgress;
}

export interface ComplaintPrefill {
  incidentType: string;
  description: string;
  suspectVpa?: string;
  suspectPhone?: string;
  suspectUrl?: string;
}

// ---------------------------------------------------------------------------
// Grading (mirrors backend/app/services/scam_room_service.py for guests)
// ---------------------------------------------------------------------------

const POINTS_CORRECT_FIRST = 100;
const POINTS_CORRECT_AFTER_REPLY = 70;
const POINTS_PER_FLAG = 10;

export function visibleFlagIds(sc: Scenario, replied: boolean): string[] {
  const shown = new Set(sc.messages.map(m => m.id));
  if (replied && sc.reply) sc.reply.follow_up.forEach(m => shown.add(m.id));
  return sc.flags.filter(f => shown.has(f.message)).map(f => f.id);
}

export function maxPoints(sc: Scenario): number {
  let best = POINTS_CORRECT_FIRST + POINTS_PER_FLAG * visibleFlagIds(sc, false).length;
  if (sc.kind === 'scam') {
    best = Math.max(best, POINTS_CORRECT_AFTER_REPLY + POINTS_PER_FLAG * visibleFlagIds(sc, true).length);
  }
  return best;
}

export function gradeLocally(sc: Scenario, actions: Action[], flagsSpotted: string[]): Grade {
  const final = actions[actions.length - 1];
  const correct = sc.correct_actions.includes(final);
  const base = correct ? (actions.length === 1 ? POINTS_CORRECT_FIRST : POINTS_CORRECT_AFTER_REPLY) : 0;
  const visible = visibleFlagIds(sc, actions[0] === 'reply');
  const spotted = visible.filter(id => flagsSpotted.includes(id));
  return {
    scenario_id: sc.id,
    correct,
    final_action: final,
    points: base + POINTS_PER_FLAG * spotted.length,
    max_points: maxPoints(sc),
    spotted_flags: spotted,
    missed_flags: visible.filter(id => !spotted.includes(id)),
    loss: correct ? 0 : sc.outcomes[final]?.loss ?? 0,
  };
}

// ---------------------------------------------------------------------------
// Highlighting: split text into plain and flagged segments
// ---------------------------------------------------------------------------

export interface Mark { id: string; start: number; end: number; why: string }
export type Segment = { text: string; mark?: Mark };

/** Non-overlapping marks in text order; earlier/longer marks win overlaps. */
export function segmentText(text: string, marks: Mark[]): Segment[] {
  const sorted = [...marks]
    .filter(m => m.start >= 0 && m.end > m.start && m.end <= text.length)
    .sort((a, b) => a.start - b.start || b.end - a.end);
  const kept: Mark[] = [];
  for (const m of sorted) {
    if (!kept.length || m.start >= kept[kept.length - 1].end) kept.push(m);
  }
  const out: Segment[] = [];
  let pos = 0;
  for (const m of kept) {
    if (m.start > pos) out.push({ text: text.slice(pos, m.start) });
    out.push({ text: text.slice(m.start, m.end), mark: m });
    pos = m.end;
  }
  if (pos < text.length) out.push({ text: text.slice(pos) });
  return out;
}

/**
 * Splits a chat message into tappable phrases. Flagged phrases and ordinary ones
 * look identical, so the player has to judge them. Text without letters is not tappable.
 */
export function tappableChunks(text: string, marks: Mark[]): { text: string; flagId?: string; tappable: boolean }[] {
  return segmentText(text, marks).flatMap(seg => {
    if (seg.mark) return [{ text: seg.text, flagId: seg.mark.id, tappable: true }];
    const parts: string[] = [];
    let cur = '';
    for (const word of seg.text.match(/\s+|\S+/g) ?? []) {
      cur += word;
      if (/[.,!?:;]$/.test(word)) { parts.push(cur); cur = ''; }
    }
    if (cur) parts.push(cur);
    return parts.map(p => ({ text: p, tappable: /[\p{L}\p{N}]/u.test(p) }));
  });
}

/** Every case-insensitive occurrence of each term, labelled with its explanation. */
export function findTerms(text: string, terms: { term: string; why: string }[]): Mark[] {
  const lower = text.toLowerCase();
  const marks: Mark[] = [];
  terms.forEach(({ term, why }, ti) => {
    const t = term.trim().toLowerCase();
    if (t.length < 2) return;
    let from = 0;
    let n = 0;
    while (n < 20) {
      const at = lower.indexOf(t, from);
      if (at < 0) break;
      marks.push({ id: `t${ti}-${n}`, start: at, end: at + t.length, why });
      from = at + t.length;
      n += 1;
    }
  });
  return marks;
}

// ---------------------------------------------------------------------------
// "Got a real message?" helpers
// ---------------------------------------------------------------------------

/**
 * Phrases that ask the reader to scan / approve / enter a PIN in order to RECEIVE money.
 * /safety/upi-analyze flags every "receiving" request, so only claim that direction when
 * the message really says it. Advice such as "never enter your PIN" does not count.
 */
export function receiveTrapTerms(text: string): string[] {
  const gain = /receiv|refund|cash\s?back|\bwon\b|prize|credit|claim|అందుకో|రీఫండ్|క్యాష్\u200c?బ్యాక్|గెలిచ|బహుమతి|జమ/i;
  if (!gain.test(text)) return [];
  const ask = /(?:enter|use|type|put)\s+(?:\w+\s+){0,2}pin\b|scan\s+(?:\w+\s+){0,2}(?:qr|code)\b|\bapprove\b|collect request|PIN\s*ఎంటర్|స్కాన్\s*చే|ఆమోదించ/gi;
  const found: string[] = [];
  for (const m of text.matchAll(ask)) {
    const at = m.index ?? 0;
    const before = text.slice(Math.max(0, at - 25), at);
    if (!/(?:never|not|n't|n’t)\s+(?:\w+\s+){0,2}$/i.test(before)) found.push(m[0]);
  }
  return found;
}

export interface ScanIndicator { category: string; text_snippet: string }
export type Verdict = 'scam' | 'suspicious' | 'clear';

/**
 * Merges the /safety/scan and /safety/upi-analyze answers into one verdict with highlightable terms.
 * `why` is a key under room.why in src/i18n.
 */
export function combineVerdict(
  text: string,
  scan: { risk_score: number; suspect_indicators: ScanIndicator[] },
  upi: { risk_verdict: string; matched_terms?: string[] },
): { verdict: Verdict; reasons: { terms: string[]; why: string }[] } {
  // The scanner reads the "@bank" half of a UPI ID as a chat handle; that alone is not a red flag.
  const vpas = text.match(/[a-zA-Z0-9._-]{2,}@[a-zA-Z][a-zA-Z0-9]+/g) ?? [];
  let score = scan.risk_score;
  const reasons: { terms: string[]; why: string }[] = [];
  for (const ind of scan.suspect_indicators) {
    const all = ind.text_snippet.split(', ').filter(Boolean);
    const terms = ind.category === 'off_platform_recruitment'
      ? all.filter(term => !(term.startsWith('@') && vpas.some(v => v.endsWith(term))))
      : all;
    if (!terms.length) { score -= 25; continue; }
    reasons.push({ terms, why: ind.category });
  }

  const trap = [...new Set(receiveTrapTerms(text))];
  const upiRisky = upi.risk_verdict === 'HIGH_RISK_SCAM';
  if (upiRisky && trap.length) {
    reasons.unshift({ terms: trap, why: 'receiveRule' });
  } else if (upiRisky && upi.matched_terms?.length) {
    reasons.push({ terms: upi.matched_terms, why: 'upiBait' });
  }

  const verdict: Verdict = score >= 50 || (upiRisky && trap.length > 0)
    ? 'scam'
    : score >= 25 || upiRisky ? 'suspicious' : 'clear';
  return { verdict, reasons };
}

export function formatRupees(n: number): string {
  return `₹${Math.max(0, Math.round(n)).toLocaleString('en-IN')}`;
}

export function extractSuspects(text: string): { vpa?: string; phone?: string; url?: string } {
  const vpa = text.match(/\b[a-zA-Z0-9._-]{2,}@[a-zA-Z][a-zA-Z0-9]{1,}\b(?!\.)/)?.[0];
  const phone = text.match(/(?:\+91[\s-]?)?\b[6-9]\d{9}\b/)?.[0];
  const url = text.match(/\bhttps?:\/\/[^\s"']+|\bwww\.[^\s"']+/i)?.[0];
  return { vpa, phone, url };
}

export function buildComplaint(text: string, verdict: string, flags: string[], t: TFunction): ComplaintPrefill {
  const s = extractSuspects(text);
  const isUpi = Boolean(s.vpa) || /\bupi\b|collect request|qr/i.test(text);
  const lines = [
    t('room.complaint.received'),
    `"${text.trim()}"`,
    '',
    t('room.complaint.verdict', { verdict }),
  ];
  if (flags.length) lines.push(t('room.complaint.flags', { flags: flags.join('; ') }));
  lines.push('', t('room.complaint.source'));
  return {
    incidentType: isUpi ? 'UPI Payment Fraud' : 'Phishing / Deceptive Message',
    description: lines.join('\n'),
    suspectVpa: s.vpa,
    suspectPhone: s.phone,
    suspectUrl: s.url,
  };
}

/** In English whatever the screen's language, because it goes to the bank's fraud desk. */
export function buildBankBlockRequest(text: string): string {
  const s = extractSuspects(text);
  const excerpt = text.trim().replace(/\s+/g, ' ').slice(0, 300);
  const suspect = [s.vpa && `UPI ID ${s.vpa}`, s.phone && `phone ${s.phone}`, s.url && `link ${s.url}`]
    .filter(Boolean)
    .join(', ') || '[UPI ID / phone number / link, if known]';
  return [
    'To: The Fraud Desk / Branch Manager, [Your bank name]',
    'Subject: URGENT: block my card/UPI and stop unauthorised transactions',
    '',
    'Dear Sir/Madam,',
    '',
    'I am reporting a suspected fraud on my account ending [last 4 digits only].',
    `On [date] at [time] I received this message: "${excerpt}${text.trim().length > 300 ? '…' : ''}"`,
    `Suspect details: ${suspect}.`,
    '',
    'Please immediately:',
    '1. Block my debit card and UPI access.',
    '2. Hold/freeze the disputed transaction(s): UPI reference [reference number(s)], amount [amount].',
    '3. Share the complaint reference number with me.',
    '',
    'I have also reported this to the National Cybercrime Helpline 1930 / cybercrime.gov.in (acknowledgement number: [number]).',
    '',
    'Name: [your name]',
    'Registered mobile: [your mobile number]',
    '',
    'Thank you.',
  ].join('\n');
}
