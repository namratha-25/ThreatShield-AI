// Cyber Awareness Quiz: API types and UI strings (English + Telugu).
// Questions, grades and tips come from the backend data file via /api/safety/quiz.

import type { Bi, Lang } from './scamRoom';

export type OptionId = 'A' | 'B' | 'C' | 'D';

export interface QuizQuestion {
  id: string;
  category: string;
  scenario: Bi;
  options: { id: OptionId; text: Bi }[];
}

export interface QuizStart {
  session_id: string;
  will_save: boolean;
  categories: { id: string; name: Bi }[];
  questions: QuizQuestion[];
}

export interface QuizCheck {
  question_id: string;
  answer: OptionId;
  correct: boolean;
  correct_answer: OptionId;
  explanation: Bi;
  tip: Bi;
}

export interface QuizReport {
  attempt_id: string;
  saved: boolean;
  name: string | null;
  finished_at: string;
  certificate_id: string;
  score: number;
  max_score: number;
  grade: { id: string; title: Bi; message: Bi };
  categories: { id: string; name: Bi; correct: number; total: number; score: number; max_score: number }[];
  weak_spots: { category: string; name: Bi; tips: Bi[] }[];
}

export interface QuizHistory {
  attempts: {
    attempt_id: string;
    certificate_id: string;
    finished_at: string;
    score: number;
    grade: { id: string; title: Bi };
  }[];
  total_attempts: number;
  best_score: number | null;
  improvement: number | null;
}

/** Dates are shown in Indian time, like the PDF. */
export function formatDate(iso: string, lang: Lang): string {
  return new Intl.DateTimeFormat(lang === 'te' ? 'te-IN' : 'en-GB', {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata',
  }).format(new Date(iso));
}

export const QUIZ_UI = {
  en: {
    title: 'Cyber Awareness Quiz',
    intro: '20 real-life situations from UPI, SMS, calls and social media. Choose what you would do, see why, and get your certificate.',
    nameLabel: 'Name on your certificate',
    nameHint: 'Optional. You can write it in English, Telugu or Hindi.',
    start: 'Start the quiz',
    starting: 'Starting…',
    guestNote: 'You are playing as a guest. Your score will not be saved. Sign in as a citizen to keep your progress.',
    staffNote: 'Scores are saved only for citizen accounts. Your score will not be saved.',
    savedNote: 'Your score will be saved to your account.',
    signIn: 'Sign in',
    startError: 'The quiz could not be loaded. Check your connection and try again.',
    checkError: 'Your answer could not be checked. Try again. If it keeps failing, start a new quiz.',
    finishError: 'Your result could not be loaded. Your answers are safe, so try again.',
    tryAgain: 'Try again',
    startOver: 'Start a new quiz',
    question: (n: number, total: number) => `Question ${n} of ${total}`,
    correctCount: (n: number) => `${n} right so far`,
    chooseLabel: 'Choose one answer',
    checking: 'Checking your answer…',
    right: 'Right answer',
    wrong: (id: string) => `Not quite. The right answer is ${id}.`,
    yourAnswer: 'Your answer',
    tip: 'Remember this',
    next: 'Next question',
    seeResult: 'See my certificate',
    certTitle: 'Certificate of Cyber Awareness',
    presented: 'This certificate is presented to',
    anonymous: 'Cyber Safety Learner',
    completed: 'for completing the 20-question cyber safety quiz',
    scoreLabel: (s: number, m: number) => `Score: ${s} out of ${m}`,
    date: 'Date',
    certId: 'Certificate ID',
    download: 'Download certificate (PDF)',
    downloading: 'Preparing PDF…',
    downloadError: 'The PDF could not be downloaded. Please try again.',
    retake: 'Retake quiz',
    share: 'Share',
    copied: 'Result copied. Paste it anywhere to share.',
    copyError: 'Could not copy the result on this browser.',
    shareText: (s: number, m: number, grade: string) =>
      `I scored ${s}/${m} (${grade}) in the ThreatShield-AI cyber safety quiz. Can you spot the scams? If you are ever cheated online, call 1930 or visit cybercrime.gov.in`,
    weakTitle: 'Your weak spots',
    scores: 'Score by category',
    rightOf: (c: number, t: number) => `${c} of ${t} right`,
    practise: 'Practise this',
    lessons: 'Remember these',
    perfect: 'No weak spots this time: every answer was right. Share what you know with your family.',
    helpTitle: 'Lost money or got a suspicious call?',
    helpBody: 'Call the cyber crime helpline at once. The sooner you call, the better the chance of stopping the money.',
    helpCall: 'Call 1930',
    helpSite: 'Report at cybercrime.gov.in',
    historyTitle: 'Your attempts',
    historyEmpty: 'No attempts yet. Your first score will appear here.',
    historyError: 'Your attempts could not be loaded.',
    best: 'Best score',
    change: 'Since last attempt',
    total: 'Attempts',
    firstAttempt: 'First attempt',
    noChange: 'Same score',
    points: (n: number) => `${n > 0 ? '+' : '−'}${Math.abs(n)} points`,
    pdfFor: (date: string, score: number) => `PDF certificate: ${date}, score ${score}`,
  },
  te: {
    title: 'సైబర్ అవగాహన క్విజ్',
    intro: 'UPI, SMS, ఫోన్ కాల్స్, సోషల్ మీడియాలో నిజంగా ఎదురయ్యే 20 సందర్భాలు. మీరైతే ఏం చేస్తారో ఎంచుకోండి, ఎందుకో తెలుసుకోండి, సర్టిఫికెట్ పొందండి.',
    nameLabel: 'సర్టిఫికెట్‌పై మీ పేరు',
    nameHint: 'రాయకపోయినా పర్వాలేదు. తెలుగు, ఇంగ్లీష్ లేదా హిందీలో రాయవచ్చు.',
    start: 'క్విజ్ మొదలుపెట్టండి',
    starting: 'మొదలవుతోంది…',
    guestNote: 'మీరు అతిథిగా ఆడుతున్నారు. మీ స్కోరు సేవ్ కాదు. సేవ్ కావాలంటే పౌరుల ఖాతాతో సైన్ ఇన్ చేయండి.',
    staffNote: 'పౌరుల ఖాతాలకు మాత్రమే స్కోరు సేవ్ అవుతుంది. మీ స్కోరు సేవ్ కాదు.',
    savedNote: 'మీ స్కోరు మీ ఖాతాలో సేవ్ అవుతుంది.',
    signIn: 'సైన్ ఇన్',
    startError: 'క్విజ్ తెరుచుకోలేదు. మీ ఇంటర్నెట్ చూసుకుని మళ్లీ ప్రయత్నించండి.',
    checkError: 'మీ జవాబును సరిచూడలేకపోయాం. మళ్లీ ప్రయత్నించండి. అయినా కుదరకపోతే కొత్త క్విజ్ మొదలుపెట్టండి.',
    finishError: 'మీ ఫలితం తెరుచుకోలేదు. మీ జవాబులు భద్రంగానే ఉన్నాయి, మళ్లీ ప్రయత్నించండి.',
    tryAgain: 'మళ్లీ ప్రయత్నించండి',
    startOver: 'కొత్త క్విజ్ మొదలుపెట్టండి',
    question: (n: number, total: number) => `${total}లో ${n}వ ప్రశ్న`,
    correctCount: (n: number) => `ఇప్పటివరకు ${n} సరైనవి`,
    chooseLabel: 'ఒక జవాబు ఎంచుకోండి',
    checking: 'మీ జవాబును సరిచూస్తున్నాం…',
    right: 'సరైన జవాబు',
    wrong: (id: string) => `ఇది సరైనది కాదు. సరైన జవాబు ${id}.`,
    yourAnswer: 'మీ జవాబు',
    tip: 'ఇది గుర్తుంచుకోండి',
    next: 'తర్వాతి ప్రశ్న',
    seeResult: 'నా సర్టిఫికెట్ చూపించండి',
    certTitle: 'సైబర్ అవగాహన ధ్రువపత్రం',
    presented: 'ఈ ధ్రువపత్రం అందుకున్నవారు',
    anonymous: 'సైబర్ భద్రతా అభ్యాసకులు',
    completed: '20 ప్రశ్నల సైబర్ భద్రత క్విజ్‌ను పూర్తి చేశారు',
    scoreLabel: (s: number, m: number) => `స్కోరు: ${m}కి ${s}`,
    date: 'తేదీ',
    certId: 'సర్టిఫికెట్ నంబర్',
    download: 'సర్టిఫికెట్ డౌన్‌లోడ్ (PDF)',
    downloading: 'PDF సిద్ధమవుతోంది…',
    downloadError: 'PDF డౌన్‌లోడ్ కాలేదు. మళ్లీ ప్రయత్నించండి.',
    retake: 'మళ్లీ క్విజ్ ఆడండి',
    share: 'షేర్ చేయండి',
    copied: 'ఫలితం కాపీ అయింది. ఎక్కడైనా పేస్ట్ చేసి షేర్ చేయండి.',
    copyError: 'ఈ బ్రౌజర్‌లో కాపీ చేయడం కుదరలేదు.',
    shareText: (s: number, m: number, grade: string) =>
      `ThreatShield-AI సైబర్ భద్రత క్విజ్‌లో నాకు ${s}/${m} వచ్చాయి (${grade}). మీరు మోసాలను గుర్తించగలరా? ఆన్‌లైన్‌లో మోసపోతే వెంటనే 1930కు కాల్ చేయండి లేదా cybercrime.gov.in చూడండి`,
    weakTitle: 'మీరు మెరుగుపడాల్సిన అంశాలు',
    scores: 'విభాగాల వారీగా స్కోరు',
    rightOf: (c: number, t: number) => `${t}లో ${c} సరైనవి`,
    practise: 'దీనిపై శ్రద్ధ పెట్టండి',
    lessons: 'ఇవి గుర్తుంచుకోండి',
    perfect: 'ఈసారి లోపాలేమీ లేవు, అన్ని జవాబులూ సరైనవే. మీకు తెలిసింది మీ కుటుంబానికీ చెప్పండి.',
    helpTitle: 'డబ్బు పోయిందా? అనుమానాస్పద కాల్ వచ్చిందా?',
    helpBody: 'వెంటనే సైబర్ క్రైమ్ హెల్ప్‌లైన్‌కు కాల్ చేయండి. ఎంత త్వరగా కాల్ చేస్తే, డబ్బును ఆపే అవకాశం అంత ఎక్కువ.',
    helpCall: '1930కు కాల్ చేయండి',
    helpSite: 'cybercrime.gov.in లో ఫిర్యాదు చేయండి',
    historyTitle: 'మీ ప్రయత్నాలు',
    historyEmpty: 'ఇంకా ఆడలేదు. మీ మొదటి స్కోరు ఇక్కడ కనిపిస్తుంది.',
    historyError: 'మీ ప్రయత్నాలు తెరుచుకోలేదు.',
    best: 'అత్యధిక స్కోరు',
    change: 'గత ప్రయత్నంతో పోలిస్తే',
    total: 'ప్రయత్నాలు',
    firstAttempt: 'మొదటి ప్రయత్నం',
    noChange: 'అదే స్కోరు',
    points: (n: number) => `${n > 0 ? '+' : '−'}${Math.abs(n)} పాయింట్లు`,
    pdfFor: (date: string, score: number) => `PDF సర్టిఫికెట్: ${date}, స్కోరు ${score}`,
  },
};

export type QuizStrings = typeof QUIZ_UI.en;
