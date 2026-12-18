// Live Scam Room: types, UI strings (English + Telugu) and pure helpers.
// Scenario content comes from the backend data file via /api/safety/scam-room/scenarios.

export type Lang = 'en' | 'te';
export type Action = 'pay' | 'reply' | 'block';
export type Bi = { en: string; te: string };

export interface ScamMessage extends Bi { id: string }

export interface ScamFlag {
  id: string;
  message: string;
  phrase: Bi;
  why: Bi;
}

/** `loss` is money stolen; `amount` is money correctly sent in a genuine payment. */
export interface ScamOutcome { loss: number; amount?: number; reveal: Bi }

export interface Scenario {
  id: string;
  kind: 'scam' | 'genuine';
  title: Bi;
  setup: Bi;
  contact: { name: Bi; handle: string; known: boolean };
  notification: Bi;
  balance: number;
  messages: ScamMessage[];
  reply?: { text: Bi; follow_up: ScamMessage[] };
  flags: ScamFlag[];
  correct_actions: Action[];
  outcomes: Partial<Record<Action, ScamOutcome>>;
  action_labels?: Partial<Record<Action, Bi>>;
  good_signs?: { en: string[]; te: string[] };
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
// UI strings
// ---------------------------------------------------------------------------

export const UI = {
  en: {
    roomName: 'Live Scam Room',
    tagline: 'Real scams, played out on a phone. Decide what you would do.',
    enter: 'Enter the room',
    resume: (n: number) => `Continue from level ${n}`,
    restart: 'Start from level 1',
    guestNote: 'Playing as a guest. Sign in as a citizen to save your score.',
    savedNote: 'Your progress is saved to your account.',
    staffNote: 'Progress is saved only for citizen accounts.',
    saveFailed: 'Could not save this result. Your score still counts here.',
    level: (n: number, t: number) => `Level ${n} of ${t}`,
    score: 'Score',
    soundOn: 'Turn sound off',
    soundOff: 'Turn sound on',
    now: 'now',
    typing: 'typing',
    unknown: 'Not in contacts',
    saved: 'Saved contact',
    balance: 'Balance',
    spotHint: 'Tap anything that looks suspicious to flag it.',
    actions: { pay: 'Enter PIN', reply: 'Reply', block: 'Block & report' } as Record<Action, string>,
    blocked: 'You blocked and reported this number.',
    marked: 'Marked as yours.',
    paidFriend: (amt: string) => `${amt} sent ✓`,
    debited: (amt: string) => `${amt} debited`,
    replyLocked: 'You already replied. Decide now.',
    caughtHeadline: 'Scam blocked',
    genuineHeadline: 'Good call',
    lossHeadline: (amt: string) => `You just lost ${amt}`,
    falseAlarmHeadline: 'False alarm',
    noLossHeadline: 'Nothing happened, this time',
    points: (p: number, m: number) => `+${p} of ${m} points`,
    spotted: (s: number, t: number) => `You spotted ${s} of ${t} red flags.`,
    couldHave: (t: number) => `${t} red flags were hiding in plain sight.`,
    goodSigns: 'Why this one is safe',
    xray: 'X-ray replay',
    xrayAgain: 'Replay X‑ray',
    next: 'Next level',
    retry: 'Play this level again',
    finish: 'See your result',
    finaleTitle: 'Room cleared',
    finaleScore: (s: number, m: number) => `${s} / ${m}`,
    finaleCorrect: (c: number, t: number) => `${c} of ${t} calls right`,
    playAgain: 'Play again from level 1',
    checkerTitle: 'Got a real message?',
    checkerLead: 'Paste any message or UPI ID. We will X-ray it the same way.',
    checkerPlaceholder: 'Paste the SMS, chat message or UPI ID here',
    checkerButton: 'X-ray it',
    checking: 'Scanning…',
    checkerTooShort: 'Paste at least 5 characters.',
    verdictScam: 'This looks like a scam',
    verdictSuspicious: 'Suspicious. Verify before you act',
    verdictClear: 'No red flags found',
    verdictClearNote: 'That is not a guarantee. Never share a PIN or OTP, whoever asks.',
    flagsFound: (n: number) => (n === 1 ? '1 red flag found' : `${n} red flags found`),
    checkAnother: 'Check another message',
    backendError: 'Could not reach the scanner. Please try again.',
    goldenTitle: 'Golden hour',
    goldenLead: 'If you have already paid or shared a PIN/OTP, act within 60 minutes. The sooner you report, the better the chance of freezing the money.',
    goldenOver: 'The golden hour has passed. Report it anyway, right now.',
    call1930: 'Call 1930',
    call1930Sub: 'National Cybercrime Helpline',
    fileComplaint: 'File a complaint',
    fileComplaintSub: 'Pre-filled from this message',
    copyTemplate: 'Copy bank block request',
    copyTemplateSub: 'Send it to your bank now',
    copied: 'Copied',
    copyFailed: 'Copy failed. Select and copy the text manually.',
    loading: 'Loading the room…',
    loadError: 'Could not load the scenarios. Check that the backend is running.',
    you: 'You',
    open: 'Open message',
    scammer: 'Scammer',
    friend: 'Friend',
    moneyLeaving: 'Money is leaving your account',
    moneySent: 'Sending to your friend',
    youCaught: 'You spotted it',
    youMissed: 'Missed',
    haveMessage: 'Check a real message now',
    back: 'Back to the room',
    tryAgain: 'Try again',
    messageLabel: 'Message or UPI ID',
    paidWhen: 'When did you pay or share details?',
    paidAgo: (n: number) => (n === 0 ? 'Just now' : n >= 60 ? 'Over an hour ago' : `${n} min ago`),
    timeLeft: 'Time left',
    teluguLimit: 'The scanner mostly reads English, so it can miss scams written in Telugu. If unsure, call 1930.',
    receiveRule: 'You never scan, approve or enter a PIN to receive money. Doing so sends your money out.',
    upiBait: 'Refund, cashback, support and screen-sharing messages from strangers are common bait.',
  },
  te: {
    roomName: 'లైవ్ స్కామ్ రూమ్',
    tagline: 'నిజమైన మోసాలు, ఫోన్‌లో జరుగుతున్నట్టే. మీరైతే ఏం చేస్తారో నిర్ణయించండి.',
    enter: 'రూమ్‌లోకి వెళ్ళండి',
    resume: (n: number) => `లెవెల్ ${n} నుండి కొనసాగించండి`,
    restart: 'లెవెల్ 1 నుండి మొదలుపెట్టండి',
    guestNote: 'అతిథిగా ఆడుతున్నారు. స్కోర్ సేవ్ చేయడానికి సిటిజన్‌గా సైన్ ఇన్ చేయండి.',
    savedNote: 'మీ ప్రోగ్రెస్ మీ ఖాతాలో సేవ్ అవుతుంది.',
    staffNote: 'ప్రోగ్రెస్ సిటిజన్ ఖాతాలకు మాత్రమే సేవ్ అవుతుంది.',
    saveFailed: 'ఈ ఫలితాన్ని సేవ్ చేయలేకపోయాం. మీ స్కోర్ ఇక్కడ లెక్కలోకి వస్తుంది.',
    level: (n: number, t: number) => `లెవెల్ ${n} / ${t}`,
    score: 'స్కోర్',
    soundOn: 'శబ్దం ఆపండి',
    soundOff: 'శబ్దం ఆన్ చేయండి',
    now: 'ఇప్పుడే',
    typing: 'టైప్ చేస్తున్నారు',
    unknown: 'కాంటాక్ట్‌లలో లేదు',
    saved: 'సేవ్ చేసిన కాంటాక్ట్',
    balance: 'బ్యాలెన్స్',
    spotHint: 'అనుమానంగా అనిపించిన దాన్ని ట్యాప్ చేసి గుర్తించండి.',
    actions: { pay: 'PIN ఎంటర్ చేయండి', reply: 'జవాబు ఇవ్వండి', block: 'బ్లాక్ & రిపోర్ట్' } as Record<Action, string>,
    blocked: 'మీరు ఈ నంబర్‌ను బ్లాక్ చేసి రిపోర్ట్ చేశారు.',
    marked: 'మీదిగా గుర్తించారు.',
    paidFriend: (amt: string) => `${amt} పంపారు ✓`,
    debited: (amt: string) => `${amt} డెబిట్ అయ్యింది`,
    replyLocked: 'మీరు ఇప్పటికే జవాబిచ్చారు. ఇప్పుడు నిర్ణయించండి.',
    caughtHeadline: 'మోసం అడ్డుకున్నారు',
    genuineHeadline: 'సరైన నిర్ణయం',
    lossHeadline: (amt: string) => `మీరు ఇప్పుడే ${amt} కోల్పోయారు`,
    falseAlarmHeadline: 'అనవసర అలారం',
    noLossHeadline: 'ఈసారి ఏమీ జరగలేదు',
    points: (p: number, m: number) => `${m}లో +${p} పాయింట్లు`,
    spotted: (s: number, t: number) => `${t} రెడ్ ఫ్లాగ్‌లలో ${s} గుర్తించారు.`,
    couldHave: (t: number) => `${t} రెడ్ ఫ్లాగ్‌లు కళ్ళ ముందే దాగి ఉన్నాయి.`,
    goodSigns: 'ఇది ఎందుకు సురక్షితం',
    xray: 'ఎక్స్-రే రీప్లే',
    xrayAgain: 'ఎక్స్-రే మళ్ళీ చూడండి',
    next: 'తర్వాతి లెవెల్',
    retry: 'ఈ లెవెల్ మళ్ళీ ఆడండి',
    finish: 'మీ ఫలితం చూడండి',
    finaleTitle: 'రూమ్ పూర్తయింది',
    finaleScore: (s: number, m: number) => `${s} / ${m}`,
    finaleCorrect: (c: number, t: number) => `${t}లో ${c} సరైన నిర్ణయాలు`,
    playAgain: 'లెవెల్ 1 నుండి మళ్ళీ ఆడండి',
    checkerTitle: 'మీకు నిజమైన మెసేజ్ వచ్చిందా?',
    checkerLead: 'ఏదైనా మెసేజ్ లేదా UPI IDని పేస్ట్ చేయండి. అదే విధంగా ఎక్స్-రే చేస్తాం.',
    checkerPlaceholder: 'SMS, చాట్ మెసేజ్ లేదా UPI IDని ఇక్కడ పేస్ట్ చేయండి',
    checkerButton: 'ఎక్స్-రే చేయండి',
    checking: 'స్కాన్ చేస్తున్నాం…',
    checkerTooShort: 'కనీసం 5 అక్షరాలు పేస్ట్ చేయండి.',
    verdictScam: 'ఇది మోసంలా ఉంది',
    verdictSuspicious: 'అనుమానాస్పదం. చర్య తీసుకునే ముందు నిర్ధారించుకోండి',
    verdictClear: 'రెడ్ ఫ్లాగ్‌లు కనిపించలేదు',
    verdictClearNote: 'ఇది హామీ కాదు. ఎవరు అడిగినా PIN లేదా OTP ఇవ్వకండి.',
    flagsFound: (n: number) => `${n} రెడ్ ఫ్లాగ్‌లు కనిపించాయి`,
    checkAnother: 'మరో మెసేజ్ చెక్ చేయండి',
    backendError: 'స్కానర్‌ను చేరుకోలేకపోయాం. మళ్ళీ ప్రయత్నించండి.',
    goldenTitle: 'గోల్డెన్ అవర్',
    goldenLead: 'మీరు ఇప్పటికే డబ్బు పంపినా లేదా PIN/OTP చెప్పినా, 60 నిమిషాల్లో చర్య తీసుకోండి. ఎంత త్వరగా రిపోర్ట్ చేస్తే, డబ్బు ఫ్రీజ్ అయ్యే అవకాశం అంత ఎక్కువ.',
    goldenOver: 'గోల్డెన్ అవర్ దాటిపోయింది. అయినా ఇప్పుడే రిపోర్ట్ చేయండి.',
    call1930: '1930కి కాల్ చేయండి',
    call1930Sub: 'జాతీయ సైబర్ క్రైమ్ హెల్ప్‌లైన్',
    fileComplaint: 'ఫిర్యాదు చేయండి',
    fileComplaintSub: 'ఈ మెసేజ్‌తో ముందే నింపబడింది',
    copyTemplate: 'బ్యాంక్ బ్లాక్ రిక్వెస్ట్ కాపీ చేయండి',
    copyTemplateSub: 'ఇప్పుడే మీ బ్యాంక్‌కు పంపండి',
    copied: 'కాపీ అయ్యింది',
    copyFailed: 'కాపీ కాలేదు. టెక్స్ట్‌ను సెలెక్ట్ చేసి మాన్యువల్‌గా కాపీ చేయండి.',
    loading: 'రూమ్ లోడ్ అవుతోంది…',
    loadError: 'సన్నివేశాలు లోడ్ కాలేదు. బ్యాకెండ్ నడుస్తోందో చూడండి.',
    you: 'మీరు',
    open: 'మెసేజ్ తెరవండి',
    scammer: 'మోసగాడు',
    friend: 'స్నేహితురాలు',
    moneyLeaving: 'మీ ఖాతా నుండి డబ్బు వెళ్ళిపోతోంది',
    moneySent: 'మీ స్నేహితురాలికి పంపుతున్నారు',
    youCaught: 'మీరు గుర్తించారు',
    youMissed: 'గుర్తించలేదు',
    haveMessage: 'నిజమైన మెసేజ్‌ను ఇప్పుడే చెక్ చేయండి',
    back: 'రూమ్‌కి తిరిగి వెళ్ళండి',
    tryAgain: 'మళ్ళీ ప్రయత్నించండి',
    messageLabel: 'మెసేజ్ లేదా UPI ID',
    paidWhen: 'మీరు ఎప్పుడు డబ్బు పంపారు లేదా వివరాలు చెప్పారు?',
    paidAgo: (n: number) => (n === 0 ? 'ఇప్పుడే' : n >= 60 ? 'గంట కంటే ముందు' : `${n} నిమిషాల క్రితం`),
    timeLeft: 'మిగిలిన సమయం',
    teluguLimit: 'ఈ స్కానర్ ఎక్కువగా ఇంగ్లీష్ మాత్రమే చదవగలదు, కాబట్టి తెలుగులో ఉన్న మోసాలను గుర్తించకపోవచ్చు. సందేహం ఉంటే 1930కి కాల్ చేయండి.',
    receiveRule: 'డబ్బు అందుకోవడానికి స్కాన్ చేయడం, ఆమోదించడం లేదా PIN ఎంటర్ చేయడం ఎప్పుడూ అవసరం లేదు. అలా చేస్తే మీ డబ్బే పోతుంది.',
    upiBait: 'అపరిచితుల నుండి వచ్చే రీఫండ్, క్యాష్‌బ్యాక్, సపోర్ట్, స్క్రీన్ షేరింగ్ మెసేజ్‌లు సాధారణ ఎర.',
  },
};

export type UIStrings = typeof UI.en;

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

/** Why each /safety/scan indicator category matters, in both languages. */
const CATEGORY_WHY: Record<string, Bi> = {
  urgency: { en: 'Pressure to act fast, so you do not stop and check.', te: 'మీరు ఆగి చెక్ చేయకుండా తొందరపెడుతున్నారు.' },
  monetary_lure: { en: 'Easy-money promise. A common opening for job and task fraud.', te: 'సులభంగా డబ్బు వస్తుందనే ఎర. ఉద్యోగ మోసాలు ఇలాగే మొదలవుతాయి.' },
  advance_fee: { en: 'Asks you to pay first. Genuine employers and prizes never do.', te: 'ముందు డబ్బు కట్టమంటున్నారు. నిజమైన ఉద్యోగాలు, బహుమతులు అలా అడగవు.' },
  off_platform_recruitment: { en: 'Moves you to a private chat that is hard to trace.', te: 'గుర్తించడం కష్టమైన ప్రైవేట్ చాట్‌కు మిమ్మల్ని తీసుకెళ్తున్నారు.' },
  sensitive_request: { en: 'Mentions a PIN, OTP or bank details. Never share these with anyone.', te: 'PIN, OTP లేదా బ్యాంక్ వివరాల ప్రస్తావన ఉంది. వీటిని ఎవరికీ చెప్పకండి.' },
  impersonation: { en: 'Uses the name of a bank, courier or office. Check on their official app.', te: 'బ్యాంక్, కొరియర్ లేదా ఆఫీస్ పేరు వాడుతున్నారు. వారి అధికారిక యాప్‌లో చెక్ చేయండి.' },
  suspicious_link: { en: 'A link or app file from a message. Do not open or install it.', te: 'మెసేజ్‌లో వచ్చిన లింక్ లేదా యాప్ ఫైల్. తెరవకండి, ఇన్‌స్టాల్ చేయకండి.' },
};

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

/** Merges the /safety/scan and /safety/upi-analyze answers into one verdict with highlightable terms. */
export function combineVerdict(
  text: string,
  scan: { risk_score: number; suspect_indicators: ScanIndicator[] },
  upi: { risk_verdict: string; matched_terms?: string[] },
): { verdict: Verdict; reasons: { terms: string[]; why: Bi }[] } {
  // The scanner reads the "@bank" half of a UPI ID as a chat handle; that alone is not a red flag.
  const vpas = text.match(/[a-zA-Z0-9._-]{2,}@[a-zA-Z][a-zA-Z0-9]+/g) ?? [];
  let score = scan.risk_score;
  const reasons: { terms: string[]; why: Bi }[] = [];
  for (const ind of scan.suspect_indicators) {
    const all = ind.text_snippet.split(', ').filter(Boolean);
    const terms = ind.category === 'off_platform_recruitment'
      ? all.filter(term => !(term.startsWith('@') && vpas.some(v => v.endsWith(term))))
      : all;
    if (!terms.length) { score -= 25; continue; }
    reasons.push({ terms, why: CATEGORY_WHY[ind.category] ?? { en: ind.category, te: ind.category } });
  }

  const trap = [...new Set(receiveTrapTerms(text))];
  const upiRisky = upi.risk_verdict === 'HIGH_RISK_SCAM';
  if (upiRisky && trap.length) {
    reasons.unshift({ terms: trap, why: { en: UI.en.receiveRule, te: UI.te.receiveRule } });
  } else if (upiRisky && upi.matched_terms?.length) {
    reasons.push({ terms: upi.matched_terms, why: { en: UI.en.upiBait, te: UI.te.upiBait } });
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

export function buildComplaint(text: string, verdict: string, flags: string[]): ComplaintPrefill {
  const s = extractSuspects(text);
  const isUpi = Boolean(s.vpa) || /\bupi\b|collect request|qr/i.test(text);
  const lines = [
    'Suspicious message received:',
    `"${text.trim()}"`,
    '',
    `ThreatShield X-ray verdict: ${verdict}.`,
  ];
  if (flags.length) lines.push(`Red flags found: ${flags.join('; ')}.`);
  lines.push('', 'Reported from the Live Scam Room message checker.');
  return {
    incidentType: isUpi ? 'UPI Payment Fraud' : 'Phishing / Deceptive Message',
    description: lines.join('\n'),
    suspectVpa: s.vpa,
    suspectPhone: s.phone,
    suspectUrl: s.url,
  };
}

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
