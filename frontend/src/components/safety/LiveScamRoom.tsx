import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import {
  Ban, Check, Copy, FileText, KeyRound, MessageSquare, PhoneCall, RotateCcw,
  ScanLine, User, UserX, Volume2, VolumeX,
} from 'lucide-react';
import { apiRequest } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { Lang, currentLang } from '../../i18n';
import type { ScamResult, UPISafetyResult } from '../../types';
import {
  buildBankBlockRequest, buildComplaint, combineVerdict, findTerms, formatRupees, gradeLocally,
  maxPoints, receiveTrapTerms, segmentText, tappableChunks,
} from './scamRoom';
import type {
  Action, ComplaintPrefill, Grade, Mark, ScamMessage, ScamRoomProgress, Scenario, Verdict,
} from './scamRoom';
import './scamRoom.css';

type Tone = 'message' | 'loss' | 'win';
type Best = Record<string, { points: number; correct: boolean }>;

const GOLDEN_MS = 60 * 60 * 1000;

function usePrefersReducedMotion(): boolean {
  const query = '(prefers-reduced-motion: reduce)';
  const [reduced, setReduced] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const update = () => setReduced(mq.matches);
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);
  return reduced;
}

/** Short synthesised cues, so there are no audio files to load. Off until the user turns sound on. */
function useSound(enabled: boolean) {
  const ctx = useRef<AudioContext | null>(null);
  useEffect(() => () => {
    void ctx.current?.close();
    ctx.current = null;
  }, []);
  return useCallback((tone: Tone) => {
    if (!enabled) return;
    try {
      const ac = (ctx.current ??= new AudioContext());
      const notes = { message: [660], loss: [300, 180], win: [520, 780] }[tone];
      notes.forEach((freq, i) => {
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        const at = ac.currentTime + i * 0.14;
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.08, at);
        gain.gain.exponentialRampToValueAtTime(0.001, at + 0.16);
        osc.connect(gain).connect(ac.destination);
        osc.start(at);
        osc.stop(at + 0.18);
      });
    } catch {
      // Sound is decoration: carry on without it.
    }
  }, [enabled]);
}

/** Screen heading that takes focus when its screen appears, so keyboard and screen-reader users follow along. */
const ScreenTitle: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => { ref.current?.focus({ preventScroll: true }); }, []);
  return <h4 ref={ref} tabIndex={-1} className="srm-title">{children}</h4>;
};

/** Where each red flag sits in a message, in reading order. */
function marksFor(sc: Scenario, msg: ScamMessage, lang: Lang): Mark[] {
  return sc.flags
    .filter(f => f.message === msg.id)
    .map(f => {
      const start = msg[lang].indexOf(f.phrase[lang]);
      return { id: f.id, start, end: start + f.phrase[lang].length, why: f.why[lang] };
    })
    .sort((a, b) => a.start - b.start);
}

// ---------------------------------------------------------------------------
// One level: lock screen -> chat -> money flow -> result -> X-ray
// ---------------------------------------------------------------------------

interface LevelProps {
  sc: Scenario;
  lang: Lang;
  t: TFunction;
  reduced: boolean;
  play: (tone: Tone) => void;
  isLast: boolean;
  saveFailed: boolean;
  onGraded: (grade: Grade, actions: Action[]) => void;
  onRetry: () => void;
  onNext: () => void;
}

const Level: React.FC<LevelProps> = ({
  sc, lang, t, reduced, play, isLast, saveFailed, onGraded, onRetry, onNext,
}) => {
  const [phase, setPhase] = useState<'lock' | 'chat' | 'settle' | 'flow' | 'result' | 'xray'>('lock');
  const [shown, setShown] = useState(0);
  const [replied, setReplied] = useState(false);
  const [tapped, setTapped] = useState<Set<string>>(new Set());
  const [grade, setGrade] = useState<Grade | null>(null);
  const [xrayRun, setXrayRun] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);

  const queue = useMemo(
    () => (replied && sc.kind === 'scam' ? [...sc.messages, ...(sc.reply?.follow_up ?? [])] : sc.messages),
    [sc, replied],
  );
  const typing = phase === 'chat' && shown < queue.length;

  // Messages arrive one at a time, after a pause that depends on their length.
  useEffect(() => {
    if (!typing) return;
    const id = window.setTimeout(() => {
      setShown(n => n + 1);
      play('message');
    }, Math.min(2000, 700 + queue[shown].en.length * 14));
    return () => window.clearTimeout(id);
  }, [typing, shown, queue, play]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el && (phase === 'chat' || phase === 'settle')) el.scrollTop = el.scrollHeight;
  }, [shown, replied, typing, phase]);

  useEffect(() => {
    if (phase !== 'settle' && phase !== 'flow') return;
    const id = window.setTimeout(() => setPhase('result'), phase === 'flow' ? 3200 : 1300);
    return () => window.clearTimeout(id);
  }, [phase]);

  const toggle = (key: string) => {
    if (phase !== 'chat') return;
    setTapped(prev => {
      const next = new Set(prev);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  };

  const decide = (action: Action) => {
    if (action === 'reply' && sc.kind === 'scam') {
      setReplied(true);
      return;
    }
    const actions: Action[] = replied ? ['reply', action] : [action];
    const spotted = sc.flags.filter(f => tapped.has(f.id)).map(f => f.id);
    const g = gradeLocally(sc, actions, spotted);
    const moneyMoves = action === 'pay' && (g.loss > 0 || Boolean(sc.outcomes.pay?.amount));
    if (action === 'reply') setReplied(true);
    setGrade(g);
    setPhase(moneyMoves ? 'flow' : 'settle');
    play(g.correct ? 'win' : 'loss');
    onGraded(g, actions);
  };

  if (phase === 'lock') {
    return (
      <div className="srm-screen">
        <div className="srm-scroll">
          <div className="srm-stack srm-center">
            <ScreenTitle>{sc.setup[lang]}</ScreenTitle>
            <button type="button" className="srm-banner" onClick={() => setPhase('chat')}>
              <span className="srm-avatar" aria-hidden="true"><MessageSquare size={18} /></span>
              <span>
                <strong>{sc.contact.name[lang]} · {t('room.now')}</strong>
                <span className="srm-banner-text">{sc.notification[lang]}</span>
              </span>
            </button>
            <button type="button" className="srm-btn primary" onClick={() => setPhase('chat')}>{t('room.open')}</button>
          </div>
        </div>
      </div>
    );
  }

  if (phase === 'flow' && grade) {
    return <MoneyFlow sc={sc} loss={grade.loss} t={t} reduced={reduced} />;
  }

  if (phase === 'result' && grade) {
    const total = grade.spotted_flags.length + grade.missed_flags.length;
    const headline = grade.correct
      ? (sc.kind === 'scam' ? t('room.caughtHeadline') : t('room.genuineHeadline'))
      : grade.loss > 0 ? t('room.lossHeadline', { amt: formatRupees(grade.loss) })
        : grade.final_action === 'block' ? t('room.falseAlarmHeadline') : t('room.noLossHeadline');
    return (
      <div className="srm-screen">
        <div className="srm-scroll">
          <div className="srm-stack srm-center">
            <div className={`srm-verdict srm-stack ${grade.correct ? 'good' : grade.loss > 0 ? 'bad' : 'warn'}`}>
              <ScreenTitle>{headline}</ScreenTitle>
              <p className="srm-body">{sc.outcomes[grade.final_action]?.reveal[lang]}</p>
              <p className="srm-points">{t('room.points', { p: grade.points, m: grade.max_points })}</p>
              {total > 0 && (
                <p className="srm-note">
                  {grade.spotted_flags.length ? t('room.spotted', { s: grade.spotted_flags.length, total }) : t('room.couldHave', { total })}
                </p>
              )}
            </div>
            {saveFailed && <p className="srm-note" role="status">{t('room.saveFailed')}</p>}
          </div>
        </div>
        <div className="srm-foot">
          <button type="button" className="srm-btn primary" onClick={() => setPhase('xray')}>
            <ScanLine size={18} aria-hidden="true" /> {t('room.xray')}
          </button>
          <button type="button" className="srm-btn" onClick={onNext}>{isLast ? t('room.finish') : t('room.next')}</button>
        </div>
      </div>
    );
  }

  if (phase === 'xray' && grade) {
    return (
      <div className="srm-screen">
        <div className="srm-scroll">
          <XRay key={xrayRun} sc={sc} messages={queue} spotted={grade.spotted_flags} lang={lang} t={t} reduced={reduced} />
        </div>
        <div className="srm-foot">
          <button type="button" className="srm-btn primary" onClick={onNext}>{isLast ? t('room.finish') : t('room.next')}</button>
          <div className="srm-actions">
            <button type="button" className="srm-btn" onClick={() => setXrayRun(n => n + 1)}>
              <ScanLine size={16} aria-hidden="true" /> {t('room.xrayAgain')}
            </button>
            <button type="button" className="srm-btn" onClick={onRetry}>
              <RotateCcw size={16} aria-hidden="true" /> {t('room.retry')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Chat, and the short pause after a decision
  const label = (a: Action) => sc.action_labels?.[a]?.[lang] ?? t(`room.actions.${a}`);
  const locked = phase !== 'chat' || typing;
  const ownReply = sc.reply ? <div className="srm-msg mine">{sc.reply.text[lang]}</div> : null;
  return (
    <div className="srm-screen">
      <div className="srm-contact">
        <div className="srm-avatar" aria-hidden="true">
          {sc.contact.known ? sc.contact.name[lang].charAt(0) : <User size={18} />}
        </div>
        <div>
          <strong>{sc.contact.name[lang]}</strong>
          <small>{sc.contact.known ? t('room.saved') : `${sc.contact.handle} · ${t('room.unknown')}`}</small>
        </div>
        <div className="srm-balance">{t('room.balance')}<b>{formatRupees(sc.balance)}</b></div>
      </div>
      <div className="srm-scroll" ref={scrollRef}>
        <div className="srm-chat" role="log" aria-live="polite">
          {queue.slice(0, shown).map((msg, mi) => (
            <React.Fragment key={msg.id}>
              {mi === sc.messages.length && ownReply}
              <div className="srm-msg">
                {tappableChunks(msg[lang], marksFor(sc, msg, lang)).map((c, ci) => {
                  if (!c.tappable) return <span key={ci}>{c.text}</span>;
                  const key = c.flagId ?? `${lang}:${msg.id}:${ci}`;
                  return (
                    <span
                      key={ci}
                      role="button"
                      tabIndex={0}
                      className="srm-tap"
                      aria-pressed={tapped.has(key)}
                      onClick={() => toggle(key)}
                      onKeyDown={e => {
                        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(key); }
                      }}
                    >{c.text}</span>
                  );
                })}
              </div>
            </React.Fragment>
          ))}
          {replied && shown <= sc.messages.length && ownReply}
          {typing && (
            <div className="srm-msg srm-typing" role="img" aria-label={`${sc.contact.name[lang]}: ${t('room.typing')}`}>
              <i /><i /><i />
            </div>
          )}
          {phase === 'settle' && grade?.final_action === 'block' && <div className="srm-sys">{t('room.blocked')}</div>}
          {phase === 'settle' && grade?.final_action === 'reply' && !sc.reply && <div className="srm-sys">{t('room.marked')}</div>}
        </div>
      </div>
      <div className="srm-foot">
        <p className="srm-note">{replied && sc.kind === 'scam' && !typing ? t('room.replyLocked') : t('room.spotHint')}</p>
        <div className="srm-actions">
          <button type="button" className="srm-btn" disabled={locked} onClick={() => decide('pay')}>
            <KeyRound size={16} aria-hidden="true" /> {label('pay')}
          </button>
          <button type="button" className="srm-btn" disabled={locked || replied} onClick={() => decide('reply')}>
            <MessageSquare size={16} aria-hidden="true" /> {label('reply')}
          </button>
          <button type="button" className="srm-btn wide" disabled={locked} onClick={() => decide('block')}>
            <Ban size={16} aria-hidden="true" /> {label('block')}
          </button>
        </div>
      </div>
    </div>
  );
};

const MoneyFlow: React.FC<{ sc: Scenario; loss: number; t: TFunction; reduced: boolean }> = ({ sc, loss, t, reduced }) => {
  const stolen = loss > 0;
  const amount = stolen ? loss : sc.outcomes.pay?.amount ?? 0;
  const [balance, setBalance] = useState(reduced ? sc.balance - amount : sc.balance);

  // The balance drains in step with the coins.
  useEffect(() => {
    if (reduced) return;
    let frame = 0;
    const start = performance.now() + 400;
    const step = (now: number) => {
      const p = Math.min(1, Math.max(0, (now - start) / 1600));
      setBalance(sc.balance - amount * p);
      if (p < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [sc, amount, reduced]);

  return (
    <div className={`srm-screen srm-flow ${stolen ? 'bad' : 'good'}`}>
      <ScreenTitle>{stolen ? t('room.moneyLeaving') : t('room.moneySent')}</ScreenTitle>
      <div className="srm-track" aria-hidden="true">
        <div className="srm-party"><div><User size={26} /></div>{t('room.you')}</div>
        {[0, 1, 2, 3, 4, 5].map(i => (
          <span key={i} className="srm-coin" style={{ animationDelay: `${0.3 + i * 0.22}s` }}>₹</span>
        ))}
        <div className="srm-party"><div>{stolen ? <UserX size={26} /> : <User size={26} />}</div>{stolen ? t('room.scammer') : t('room.friend')}</div>
      </div>
      <div aria-hidden="true">
        <p className="srm-note">{t('room.balance')}</p>
        <p className="srm-big">{formatRupees(balance)}</p>
      </div>
      <p className="srm-points" role="status" style={{ color: stolen ? 'var(--danger)' : 'var(--good)' }}>
        {stolen ? t('room.debited', { amt: formatRupees(amount) }) : t('room.paidFriend', { amt: formatRupees(amount) })}
      </p>
    </div>
  );
};

interface XRayProps {
  sc: Scenario;
  messages: ScamMessage[];
  spotted: string[];
  lang: Lang;
  t: TFunction;
  reduced: boolean;
}

/** Replays the chat and burns in each red flag where it appeared, with the reason right below it. */
const XRay: React.FC<XRayProps> = ({ sc, messages, spotted, lang, t, reduced }) => {
  const order = useMemo(
    () => messages.flatMap(m => marksFor(sc, m, lang).map(k => k.id)),
    [sc, messages, lang],
  );
  const [revealed, setRevealed] = useState(reduced ? order.length : 0);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (revealed >= order.length) return;
    const id = window.setTimeout(() => setRevealed(n => n + 1), 1400);
    return () => window.clearTimeout(id);
  }, [revealed, order.length]);

  // Follow the newest flag, scrolling only inside the phone.
  useEffect(() => {
    if (reduced || revealed === 0) return;
    const item = box.current?.querySelector<HTMLElement>(`[data-flag="${order[revealed - 1]}"]`);
    const scroller = box.current?.parentElement;
    if (!item || !scroller) return;
    const below = item.getBoundingClientRect().bottom - scroller.getBoundingClientRect().bottom + 16;
    if (below > 0) scroller.scrollBy({ top: below, behavior: 'smooth' });
  }, [revealed, order, reduced]);

  const num = (id: string) => order.indexOf(id) + 1;
  return (
    <div className="srm-xray srm-stack" ref={box}>
      <div className="srm-beam" aria-hidden="true" />
      <ScreenTitle>{t('room.xray')}</ScreenTitle>
      {messages.map(msg => {
        const marks = marksFor(sc, msg, lang).filter(m => num(m.id) <= revealed);
        return (
          <div key={msg.id}>
            <div className="srm-msg">
              {segmentText(msg[lang], marks).map((s, i) => (s.mark
                ? <mark key={s.mark.id} className="srm-mark">{s.text}<sup>{num(s.mark.id)}</sup></mark>
                : <span key={`p${i}`}>{s.text}</span>))}
            </div>
            {marks.length > 0 && (
              <ul className="srm-why">
                {marks.map(m => {
                  const hit = spotted.includes(m.id);
                  return (
                    <li key={m.id} data-flag={m.id}>
                      <b>{num(m.id)}</b>
                      <span><small className={hit ? 'hit' : ''}>{hit ? t('room.youCaught') : t('room.youMissed')}</small>{m.why}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}
      {sc.good_signs && (
        <div className="srm-verdict good">
          <p className="srm-points">{t('room.goodSigns')}</p>
          <ul className="srm-signs">
            {sc.good_signs[lang].map(g => <li key={g}><Check size={16} aria-hidden="true" /><span>{g}</span></li>)}
          </ul>
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// "Got a real message?" and the golden hour
// ---------------------------------------------------------------------------

interface CheckerProps { t: TFunction; onFileComplaint: (prefill: ComplaintPrefill) => void }
interface CheckResult { text: string; verdict: Verdict; reasons: ReturnType<typeof combineVerdict>['reasons'] }

const Checker: React.FC<CheckerProps> = ({ t, onFileComplaint }) => {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<'short' | 'backend' | null>(null);
  const [result, setResult] = useState<CheckResult | null>(null);

  const scan = async (e: React.FormEvent) => {
    e.preventDefault();
    const msg = text.trim();
    if (msg.length < 5) { setError('short'); return; }
    setBusy(true);
    setError(null);
    try {
      const [scam, upi] = await Promise.all([
        apiRequest<ScamResult>('/safety/scan', {
          method: 'POST',
          body: JSON.stringify({ message_text: msg, source_channel: 'text', save_to_cases: false }),
        }),
        apiRequest<UPISafetyResult>('/safety/upi-analyze', {
          method: 'POST',
          body: JSON.stringify({
            message_or_vpa: msg,
            transaction_direction: receiveTrapTerms(msg).length ? 'receiving' : 'sending',
            is_known_contact: false,
          }),
        }),
      ]);
      setResult({ text: msg, ...combineVerdict(msg, scam, upi) });
    } catch {
      setError('backend');
    } finally {
      setBusy(false);
    }
  };

  if (!result) {
    return (
      <form className="srm-stack" onSubmit={scan}>
        <ScreenTitle>{t('room.checkerTitle')}</ScreenTitle>
        <p className="srm-body">{t('room.checkerLead')}</p>
        <textarea
          className="srm-input"
          aria-label={t('room.messageLabel')}
          placeholder={t('room.checkerPlaceholder')}
          maxLength={5000}
          value={text}
          onChange={e => setText(e.target.value)}
        />
        {error && <p className="srm-error" role="alert">{error === 'short' ? t('room.checkerTooShort') : t('room.backendError')}</p>}
        <button type="submit" className="srm-btn primary" disabled={busy}>
          <ScanLine size={18} aria-hidden="true" /> {busy ? t('room.checking') : t('room.checkerButton')}
        </button>
      </form>
    );
  }

  const why = (reason: string) => t(`room.why.${reason}`, { defaultValue: reason });
  const marks = findTerms(result.text, result.reasons.flatMap(r => r.terms.map(term => ({ term, why: why(r.why) }))));
  const headline = { scam: t('room.verdictScam'), suspicious: t('room.verdictSuspicious'), clear: t('room.verdictClear') }[result.verdict];
  return (
    <div className="srm-stack">
      <div className={`srm-verdict srm-stack ${{ scam: 'bad', suspicious: 'warn', clear: 'good' }[result.verdict]}`}>
        <ScreenTitle>{headline}</ScreenTitle>
        <p className="srm-body">
          {result.verdict === 'clear' ? t('room.verdictClearNote') : t('room.flagsFound', { count: result.reasons.length })}
        </p>
        {result.verdict === 'clear' && /[\u0900-\u097F\u0C00-\u0C7F]/.test(result.text) && <p className="srm-body">{t('room.nonEnglishLimit')}</p>}
      </div>
      <div className="srm-xray">
        <div className="srm-beam" aria-hidden="true" />
        <div className="srm-msg srm-scan-text">
          {segmentText(result.text, marks).map((s, i) => (s.mark
            ? <mark key={i} className="srm-mark">{s.text}</mark>
            : <span key={i}>{s.text}</span>))}
        </div>
        <ul className="srm-why">
          {result.reasons.map((r, i) => (
            <li key={i}><b>{i + 1}</b><span><small>{r.terms.join(' · ')}</small>{why(r.why)}</span></li>
          ))}
        </ul>
      </div>
      {result.verdict !== 'clear' && (
        <GoldenHour
          t={t}
          text={result.text}
          onComplaint={() => onFileComplaint(buildComplaint(
            result.text, headline, result.reasons.map(r => why(r.why).replace(/[.।]$/, '')), t,
          ))}
        />
      )}
      <button type="button" className="srm-btn" onClick={() => { setResult(null); setText(''); }}>{t('room.checkAnother')}</button>
    </div>
  );
};

const GoldenHour: React.FC<{ t: TFunction; text: string; onComplaint: () => void }> = ({ t, text, onComplaint }) => {
  const [openedAt] = useState(() => Date.now());
  const [ago, setAgo] = useState(0);
  const [now, setNow] = useState(openedAt);
  const [copy, setCopy] = useState<'idle' | 'done' | 'failed'>('idle');

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Measured against the clock, so a sleeping phone or background tab does not slow it down.
  const left = Math.max(0, openedAt - ago * 60_000 + GOLDEN_MS - now);
  const secs = Math.ceil(left / 1000);
  const clock = `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;
  const template = buildBankBlockRequest(text);

  const copyTemplate = async () => {
    try {
      await navigator.clipboard.writeText(template);
      setCopy('done');
    } catch {
      setCopy('failed');
    }
  };

  return (
    <div className="srm-golden">
      <h4>{t('room.goldenTitle')}</h4>
      <p className="srm-body">{left > 0 ? t('room.goldenLead') : t('room.goldenOver')}</p>
      <div className="srm-clock">
        <div
          className="srm-ring"
          role="timer"
          aria-label={`${t('room.timeLeft')}: ${clock}`}
          style={{ '--left': (left / GOLDEN_MS) * 100 } as React.CSSProperties}
        >{clock}</div>
        <label>
          {t('room.paidWhen')}
          <select value={ago} onChange={e => setAgo(Number(e.target.value))}>
            {[0, 15, 30, 45, 60].map(n => <option key={n} value={n}>{n === 0 ? t('room.paidNow') : n >= 60 ? t('room.paidOverHour') : t('room.paidAgo', { minutes: n })}</option>)}
          </select>
        </label>
      </div>
      <a className="srm-btn danger srm-act" href="tel:1930">
        <PhoneCall size={20} aria-hidden="true" /><span>{t('room.call1930')}<small>{t('room.call1930Sub')}</small></span>
      </a>
      <button type="button" className="srm-btn srm-act" onClick={onComplaint}>
        <FileText size={20} aria-hidden="true" /><span>{t('room.fileComplaint')}<small>{t('room.fileComplaintSub')}</small></span>
      </button>
      <button type="button" className="srm-btn srm-act" onClick={copyTemplate}>
        {copy === 'done' ? <Check size={20} aria-hidden="true" /> : <Copy size={20} aria-hidden="true" />}
        <span aria-live="polite">{copy === 'done' ? t('room.copied') : t('room.copyTemplate')}<small>{t('room.copyTemplateSub')}</small></span>
      </button>
      {copy === 'failed' && (
        <>
          <p className="srm-error" role="alert">{t('room.copyFailed')}</p>
          <textarea className="srm-input" readOnly aria-label={t('room.copyTemplate')} value={template} onFocus={e => e.target.select()} />
        </>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// The room
// ---------------------------------------------------------------------------

function bestFrom(progress: ScamRoomProgress): Best {
  return Object.fromEntries(progress.levels
    .filter(l => l.played)
    .map(l => [l.scenario_id, { points: l.best_points, correct: l.ever_correct }]));
}

export const LiveScamRoom: React.FC<{ onFileComplaint: (prefill: ComplaintPrefill) => void }> = ({ onFileComplaint }) => {
  const { user, hasRole } = useAuth();
  const canSave = hasRole('citizen');
  const reduced = usePrefersReducedMotion();

  const { t } = useTranslation();
  const lang = currentLang();
  const [sound, setSound] = useState(false);
  const [scenarios, setScenarios] = useState<Scenario[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [best, setBest] = useState<Best>({});
  const [saveFailed, setSaveFailed] = useState(false);
  const [screen, setScreen] = useState<'intro' | 'level' | 'finale' | 'checker'>('intro');
  const [idx, setIdx] = useState(0);
  const [run, setRun] = useState(0);
  const [lost, setLost] = useState(false);
  const play = useSound(sound);

  const load = useCallback(async () => {
    setLoadError(false);
    try {
      const data = await apiRequest<{ scenarios: Scenario[] }>('/safety/scam-room/scenarios');
      setScenarios(data.scenarios);
    } catch {
      setLoadError(true);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    setBest({});
    if (!canSave) return;
    let stale = false;
    apiRequest<ScamRoomProgress>('/safety/scam-room/progress')
      .then(p => { if (!stale) setBest(bestFrom(p)); })
      .catch(() => { /* Play still works; saving reports its own failure. */ });
    return () => { stale = true; };
  }, [canSave, user?.id]);

  const startLevel = (i: number) => {
    setIdx(i);
    setRun(n => n + 1);
    setLost(false);
    setSaveFailed(false);
    setScreen('level');
  };

  // Shown at once from the local grade; the server's own grade then replaces it for signed-in players.
  const handleGraded = async (g: Grade, actions: Action[]) => {
    setLost(g.loss > 0);
    setBest(prev => {
      const old = prev[g.scenario_id];
      return {
        ...prev,
        [g.scenario_id]: { points: Math.max(old?.points ?? 0, g.points), correct: Boolean(old?.correct) || g.correct },
      };
    });
    if (!canSave) return;
    try {
      const saved = await apiRequest<Grade>('/safety/scam-room/attempts', {
        method: 'POST',
        body: JSON.stringify({ scenario_id: g.scenario_id, actions, flags_spotted: g.spotted_flags }),
      });
      if (saved.progress) setBest(bestFrom(saved.progress));
    } catch {
      setSaveFailed(true);
    }
  };

  const list = scenarios ?? [];
  const score = Object.values(best).reduce((sum, b) => sum + b.points, 0);
  const firstUnplayed = list.findIndex(s => !best[s.id]);
  const canResume = firstUnplayed > 0;

  let content: React.ReactNode;
  if (screen === 'checker') {
    content = (
      <div className="srm-screen">
        <div className="srm-scroll"><Checker t={t} onFileComplaint={onFileComplaint} /></div>
        <div className="srm-foot">
          <button type="button" className="srm-btn" onClick={() => setScreen('intro')}>{t('room.back')}</button>
        </div>
      </div>
    );
  } else if (screen === 'intro' || !scenarios) {
    content = (
      <div className="srm-screen">
        <div className="srm-scroll">
          <div className="srm-stack srm-center">
            <h4 className="srm-title">{t('room.tagline')}</h4>
            {scenarios ? (
              <>
                <p className="srm-note">{canSave ? t('room.savedNote') : user ? t('room.staffNote') : t('room.guestNote')}</p>
                <button type="button" className="srm-btn primary" onClick={() => startLevel(canResume ? firstUnplayed : 0)}>
                  {canResume ? t('room.resume', { n: firstUnplayed + 1 }) : t('room.enter')}
                </button>
                {canResume && <button type="button" className="srm-btn" onClick={() => startLevel(0)}>{t('room.restart')}</button>}
              </>
            ) : (
              <>
                <p className="srm-note" role="status">{loadError ? t('room.loadError') : t('room.loading')}</p>
                {loadError && <button type="button" className="srm-btn primary" onClick={load}>{t('room.tryAgain')}</button>}
              </>
            )}
            <button type="button" className="srm-btn" onClick={() => setScreen('checker')}>
              <ScanLine size={18} aria-hidden="true" /> {t('room.haveMessage')}
            </button>
          </div>
        </div>
      </div>
    );
  } else if (screen === 'finale') {
    content = (
      <div className="srm-screen">
        <div className="srm-scroll">
          <div className="srm-stack">
            <div className="srm-verdict good srm-stack">
              <p className="srm-points">{t('room.finaleTitle')}</p>
              <p className="srm-big">{t('room.finaleScore', { s: score, m: list.reduce((sum, s) => sum + maxPoints(s), 0) })}</p>
              <p className="srm-body">{t('room.finaleCorrect', { c: Object.values(best).filter(b => b.correct).length, total: list.length })}</p>
            </div>
            <Checker t={t} onFileComplaint={onFileComplaint} />
          </div>
        </div>
        <div className="srm-foot">
          <button type="button" className="srm-btn" onClick={() => startLevel(0)}>
            <RotateCcw size={16} aria-hidden="true" /> {t('room.playAgain')}
          </button>
        </div>
      </div>
    );
  } else {
    const isLast = idx === list.length - 1;
    content = (
      <Level
        key={`${idx}-${run}`}
        sc={list[idx]}
        lang={lang}
        t={t}
        reduced={reduced}
        play={play}
        isLast={isLast}
        saveFailed={saveFailed}
        onGraded={handleGraded}
        onRetry={() => startLevel(idx)}
        onNext={() => (isLast ? setScreen('finale') : startLevel(idx + 1))}
      />
    );
  }

  return (
    <section className="srm" lang={lang} aria-label={t('room.roomName')}>
      <div className="srm-head">
        <h3>{t('room.roomName')}</h3>
        <div className="srm-tools">
          <button type="button" className="srm-tool" onClick={() => setSound(s => !s)} aria-label={sound ? t('room.soundOn') : t('room.soundOff')}>
            {sound ? <Volume2 size={18} /> : <VolumeX size={18} />}
          </button>
        </div>
      </div>
      <div className={`srm-phone ${lost ? 'is-loss' : ''}`}>
        <div className="srm-status">
          <span>{screen === 'level' && list.length ? t('room.level', { n: idx + 1, total: list.length }) : t('room.roomName')}</span>
          <span>{t('room.score')} {score}</span>
        </div>
        <div className="srm-progress" aria-hidden="true">
          {list.map((s, i) => (
            <i
              key={s.id}
              className={screen === 'level' && i === idx ? 'here' : best[s.id] ? (best[s.id].correct ? 'done' : 'wrong') : ''}
            />
          ))}
        </div>
        {content}
      </div>
    </section>
  );
};
