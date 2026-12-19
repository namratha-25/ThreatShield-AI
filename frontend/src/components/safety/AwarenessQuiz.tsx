import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, Download, Lightbulb, PhoneCall, RotateCcw, Share2, Shield, X } from 'lucide-react';

import { API_BASE, apiRequest } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { Lang, currentLang } from '../../i18n';
import { ListenButton } from '../../voice/speech';
import {
  OptionId, QuizCheck, QuizHistory, QuizReport, QuizStart, formatDate,
} from './quizText';
import './awarenessQuiz.css';

async function downloadCertificate(attemptId: string, certificateId: string, lang: Lang) {
  const token = localStorage.getItem('threatshield_token');
  const res = await fetch(`${API_BASE}/safety/quiz/attempts/${attemptId}/certificate?lang=${lang}`, {
    headers: { 'Accept-Language': lang, ...(token ? { 'Accept-Language': currentLang(), Authorization: `Bearer ${token}` } : {}) },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = `ThreatShield_${certificateId}_${lang}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function copyText(text: string) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }
  // Phones opening the site over plain http have no clipboard API.
  const focused = document.activeElement as HTMLElement | null;
  const box = document.createElement('textarea');
  box.value = text;
  box.style.position = 'fixed';
  box.style.opacity = '0';
  document.body.appendChild(box);
  box.select();
  const ok = document.execCommand('copy');
  box.remove();
  focused?.focus();
  if (!ok) throw new Error('copy failed');
}

// ---------------------------------------------------------------------------
// One question at a time
// ---------------------------------------------------------------------------

interface PlayProps {
  quiz: QuizStart;
  lang: Lang;
  t: TFunction;
  onFinished: (report: QuizReport) => void;
  onStartOver: () => void;
}

const Play: React.FC<PlayProps> = ({ quiz, lang, t, onFinished, onStartOver }) => {
  const [idx, setIdx] = useState(0);
  const [chosen, setChosen] = useState<OptionId | null>(null);
  const [result, setResult] = useState<QuizCheck | null>(null);
  const [rightCount, setRightCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<'check' | 'finish' | null>(null);
  const scenarioRef = useRef<HTMLHeadingElement>(null);
  const feedbackRef = useRef<HTMLHeadingElement>(null);

  const q = quiz.questions[idx];
  const total = quiz.questions.length;
  const category = quiz.categories.find(c => c.id === q.category);
  const answered = idx + (result ? 1 : 0);

  // Focus follows the quiz, so keyboard and screen-reader users are never left behind.
  useEffect(() => { scenarioRef.current?.focus(); }, [idx]);
  useEffect(() => { if (result) feedbackRef.current?.focus(); }, [result]);

  const check = async (answer: OptionId) => {
    setChosen(answer);
    setError(null);
    setBusy(true);
    try {
      const res = await apiRequest<QuizCheck>('/safety/quiz/check', {
        method: 'POST',
        body: JSON.stringify({ session_id: quiz.session_id, question_id: q.id, answer }),
      });
      setResult(res);
      if (res.correct) setRightCount(n => n + 1);
    } catch {
      setError('check');
    } finally {
      setBusy(false);
    }
  };

  const next = async () => {
    if (idx < total - 1) {
      setResult(null);
      setChosen(null);
      setIdx(idx + 1);
      return;
    }
    setError(null);
    setBusy(true);
    try {
      onFinished(await apiRequest<QuizReport>('/safety/quiz/finish', {
        method: 'POST',
        body: JSON.stringify({ session_id: quiz.session_id }),
      }));
    } catch {
      setError('finish');
      setBusy(false);
    }
  };

  return (
    <div className="qz-panel">
      <div className="qz-meta">
        <strong>{t('quiz.question', { n: idx + 1, total })}</strong>
        <span>{t('quiz.correctCount', { n: rightCount })}</span>
      </div>
      <div
        className="qz-progress" role="progressbar" aria-label={t('quiz.question', { n: idx + 1, total })}
        aria-valuemin={0} aria-valuemax={total} aria-valuenow={answered}
      >
        <i style={{ width: `${(answered / total) * 100}%` }} />
      </div>

      <p className="qz-category">{category?.name[lang]}</p>
      <h3 className="qz-scenario" ref={scenarioRef} tabIndex={-1}>{q.scenario[lang]}</h3>

      <div className="qz-options" role="group" aria-label={t('quiz.chooseLabel')}>
        {q.options.map(o => {
          const isRight = result?.correct_answer === o.id;
          const isWrong = Boolean(result) && chosen === o.id && !isRight;
          return (
            <button
              key={o.id}
              type="button"
              className={`qz-option ${isRight ? 'right' : isWrong ? 'wrong' : chosen === o.id ? 'chosen' : ''}`}
              disabled={chosen !== null}
              onClick={() => check(o.id)}
            >
              <b>{o.id}</b>
              <span>
                {o.text[lang]}
                {(isRight || isWrong) && (
                  <small>
                    {isRight ? <Check size={15} aria-hidden="true" /> : <X size={15} aria-hidden="true" />}
                    {isRight ? t('quiz.right') : t('quiz.yourAnswer')}
                  </small>
                )}
              </span>
            </button>
          );
        })}
      </div>
      <p className="qz-sr" role="status">{busy && !result ? t('quiz.checking') : ''}</p>

      {result && (
        <div className={`qz-feedback ${result.correct ? 'right' : 'wrong'}`}>
          <h4 ref={feedbackRef} tabIndex={-1}>{result.correct ? t('quiz.right') : t('quiz.wrong', { id: result.correct_answer })}</h4>
          <p>{result.explanation[lang]}</p>
          <p className="qz-tip">
            <Lightbulb size={20} aria-hidden="true" />
            <span><b>{t('quiz.tip')}</b>{result.tip[lang]}</span>
          </p>
          <ListenButton auto text={`${result.correct ? t('quiz.right') : t('quiz.wrong', { id: result.correct_answer })} ${result.explanation[lang]}`} />
        </div>
      )}

      {error && (
        <div className="qz-error" role="alert">
          <p>{error === 'check' ? t('quiz.checkError') : t('quiz.finishError')}</p>
          {/* The server may already hold this answer, so a retry always sends the same one. */}
          {error === 'check' && (
            <div className="qz-actions">
              <button type="button" className="qz-btn primary" onClick={() => chosen && check(chosen)}>{t('quiz.tryAgain')}</button>
              <button type="button" className="qz-btn" onClick={onStartOver}>{t('quiz.startOver')}</button>
            </div>
          )}
        </div>
      )}

      {result && (
        <div className="qz-next">
          <button type="button" className="qz-btn primary" onClick={next} disabled={busy}>
            {idx === total - 1 ? t('quiz.seeResult') : t('quiz.next')} <ArrowRight size={18} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Certificate and weak spots
// ---------------------------------------------------------------------------

/** Closed wavy ring. Three of them, turned against each other, weave the edge of the seal. */
function rosette(turn: number): string {
  return Array.from({ length: 361 }, (_, i) => {
    const a = (i * Math.PI) / 180;
    const r = 52 + 7 * Math.sin(18 * a + turn * 2.1);
    return `${i ? 'L' : 'M'}${(64 + r * Math.cos(a)).toFixed(1)} ${(64 + r * Math.sin(a)).toFixed(1)}`;
  }).join('');
}
const SEAL_RINGS = [0, 1, 2].map(rosette);

const Certificate: React.FC<{ report: QuizReport; lang: Lang; t: TFunction }> = ({ report, lang, t }) => {
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => { titleRef.current?.focus(); }, []);
  return (
    <article className={`qz-cert ${report.grade.id}`}>
      <div className="qz-cert-in">
        <p className="qz-cert-brand"><Shield size={22} aria-hidden="true" /> ThreatShield-AI</p>
        <h3 className="qz-cert-title" ref={titleRef} tabIndex={-1}>{t('quiz.certTitle')}</h3>
        <p className="qz-cert-small">{t('quiz.presented')}</p>
        <p className="qz-cert-name">{report.name || t('quiz.anonymous')}</p>
        <p className="qz-cert-small">{t('quiz.completed')}</p>
        <p className="qz-cert-grade">{report.grade.title[lang]}</p>
        <p className="qz-cert-message">{report.grade.message[lang]}</p>
        <ListenButton auto text={`${t('quiz.scoreLabel', { s: report.score, m: report.max_score })}. ${report.grade.title[lang]}. ${report.grade.message[lang]}`} />
        <div className="qz-cert-foot">
          <p><strong>{formatDate(report.finished_at, lang)}</strong><span>{t('quiz.date')}</span></p>
          <svg viewBox="0 0 128 128" className="qz-seal" role="img" aria-label={t('quiz.scoreLabel', { s: report.score, m: report.max_score })}>
            {SEAL_RINGS.map(d => <path key={d} d={d} fill="none" stroke="currentColor" strokeWidth="1.1" />)}
            <circle cx="64" cy="64" r="42" fill="currentColor" />
            <text x="64" y="70" textAnchor="middle" className="qz-seal-score">{report.score}</text>
            <text x="64" y="88" textAnchor="middle" className="qz-seal-max">/ {report.max_score}</text>
          </svg>
          <p><strong className="qz-cert-id">{report.certificate_id}</strong><span>{t('quiz.certId')}</span></p>
        </div>
      </div>
    </article>
  );
};

const WeakSpots: React.FC<{ report: QuizReport; lang: Lang; t: TFunction }> = ({ report, lang, t }) => {
  const weak = report.weak_spots.map(w => w.category);
  return (
    <section className="qz-panel" aria-labelledby="qz-weak-title">
      <h3 id="qz-weak-title" className="qz-h">{t('quiz.weakTitle')}</h3>
      <div className="qz-weak">
        <div>
          <h4 className="qz-sub">{t('quiz.scores')}</h4>
          <ul className="qz-bars">
            {report.categories.map(c => (
              <li key={c.id}>
                <p><span>{c.name[lang]}</span><strong>{c.score}/{c.max_score}</strong></p>
                <div className="qz-bar" aria-hidden="true">
                  {Array.from({ length: c.total }, (_, i) => <i key={i} className={i < c.correct ? 'on' : ''} />)}
                </div>
                <p className="qz-bar-note">
                  <span>{t('quiz.rightOf', { c: c.correct, total: c.total })}</span>
                  {weak.includes(c.id) && <b>{t('quiz.practise')}</b>}
                </p>
              </li>
            ))}
          </ul>
        </div>
        <div>
          {report.weak_spots.length === 0 ? <p className="qz-perfect">{t('quiz.perfect')}</p> : (
            <>
              <h4 className="qz-sub">{t('quiz.lessons')}</h4>
              {report.weak_spots.map(w => (
                <div key={w.category} className="qz-lesson">
                  <h5>{w.name[lang]}</h5>
                  <ul>{w.tips.map(tip => <li key={tip.en}>{tip[lang]}</li>)}</ul>
                </div>
              ))}
            </>
          )}
        </div>
      </div>
      <div className="qz-help">
        <div>
          <h4>{t('quiz.helpTitle')}</h4>
          <p>{t('quiz.helpBody')}</p>
        </div>
        <div className="qz-actions">
          <a className="qz-btn danger" href="tel:1930"><PhoneCall size={18} aria-hidden="true" /> {t('quiz.helpCall')}</a>
          <a className="qz-btn" href="https://cybercrime.gov.in" target="_blank" rel="noreferrer">{t('quiz.helpSite')}</a>
        </div>
      </div>
    </section>
  );
};

// ---------------------------------------------------------------------------
// The quiz tab
// ---------------------------------------------------------------------------

export const AwarenessQuiz: React.FC = () => {
  const { user, hasRole } = useAuth();
  const canSave = hasRole('citizen');

  const { t } = useTranslation();
  const lang = currentLang();
  const [name, setName] = useState('');
  const [quiz, setQuiz] = useState<QuizStart | null>(null);
  const [report, setReport] = useState<QuizReport | null>(null);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState(false);
  const [history, setHistory] = useState<QuizHistory | null>(null);
  const [historyError, setHistoryError] = useState(false);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [notice, setNotice] = useState<'copied' | 'copyError' | 'downloadError' | null>(null);

  // OTP sign-ups are stored under a placeholder, which nobody wants on a certificate.
  useEffect(() => {
    const own = user?.full_name?.startsWith('Citizen Complainant') ? '' : user?.full_name ?? '';
    setName(prev => prev || own.slice(0, 60));
  }, [user]);

  const loadHistory = useCallback(async () => {
    if (!canSave) {
      setHistory(null);
      return;
    }
    try {
      setHistory(await apiRequest<QuizHistory>('/safety/quiz/attempts'));
      setHistoryError(false);
    } catch {
      setHistoryError(true);
    }
  }, [canSave, user?.id]);
  useEffect(() => { void loadHistory(); }, [loadHistory]);

  const start = async () => {
    setStarting(true);
    setStartError(false);
    setNotice(null);
    try {
      const started = await apiRequest<QuizStart>('/safety/quiz/start', {
        method: 'POST',
        body: JSON.stringify({ name }),
      });
      setReport(null);
      setQuiz(started);
    } catch {
      setStartError(true);
    } finally {
      setStarting(false);
    }
  };

  const finished = (result: QuizReport) => {
    setReport(result);
    setQuiz(null);
    if (result.saved) void loadHistory();
  };

  const download = async (attemptId: string, certificateId: string) => {
    setDownloading(attemptId);
    setNotice(null);
    try {
      await downloadCertificate(attemptId, certificateId, lang);
    } catch {
      setNotice('downloadError');
    } finally {
      setDownloading(null);
    }
  };

  const share = async (r: QuizReport) => {
    try {
      await copyText(t('quiz.shareText', { s: r.score, m: r.max_score, grade: r.grade.title[lang] }));
      setNotice('copied');
    } catch {
      setNotice('copyError');
    }
  };

  // The server decides who gets saved: an expired sign-in plays as a guest.
  const willSave = report ? report.saved : quiz ? quiz.will_save : canSave;
  const saveNote = (
    <p className="qz-note">
      {willSave ? t('quiz.savedNote') : user && !canSave ? t('quiz.staffNote') : t('quiz.guestNote')}
      {!willSave && (!user || canSave) && <> <Link to="/login">{t('quiz.signIn')}</Link></>}
    </p>
  );

  return (
    <section className="qz" lang={lang} aria-label={t('quiz.title')}>
      <div className="qz-head">
        <h2>{t('quiz.title')}</h2>
      </div>

      {quiz ? (
        <>
          <Play key={quiz.session_id} quiz={quiz} lang={lang} t={t} onFinished={finished} onStartOver={() => setQuiz(null)} />
          {!quiz.will_save && saveNote}
        </>
      ) : report ? (
        <>
          <Certificate report={report} lang={lang} t={t} />
          <div className="qz-actions">
            <button
              type="button" className="qz-btn primary" disabled={downloading !== null}
              onClick={() => download(report.attempt_id, report.certificate_id)}
            >
              <Download size={18} aria-hidden="true" /> {downloading === report.attempt_id ? t('quiz.downloading') : t('quiz.download')}
            </button>
            <button type="button" className="qz-btn" disabled={starting} onClick={start}>
              <RotateCcw size={18} aria-hidden="true" /> {t('quiz.retake')}
            </button>
            <button type="button" className="qz-btn" onClick={() => share(report)}>
              <Share2 size={18} aria-hidden="true" /> {t('quiz.share')}
            </button>
          </div>
        </>
      ) : (
        <form className="qz-panel qz-intro" onSubmit={e => { e.preventDefault(); void start(); }}>
          <p className="qz-lead">{t('quiz.intro')}</p>
          <div className="qz-field">
            <label htmlFor="qz-name">{t('quiz.nameLabel')}</label>
            <input
              id="qz-name" type="text" value={name} maxLength={60} autoComplete="name"
              aria-describedby="qz-name-hint" onChange={e => setName(e.target.value)}
            />
            <small id="qz-name-hint">{t('quiz.nameHint')}</small>
          </div>
          <button type="submit" className="qz-btn primary" disabled={starting}>
            {starting ? t('quiz.starting') : t('quiz.start')} <ArrowRight size={18} aria-hidden="true" />
          </button>
          {saveNote}
        </form>
      )}

      <div role="status" className={notice || startError ? 'qz-toast' : 'qz-sr'}>
        {startError ? t('quiz.startError') : notice ? t(`quiz.${notice}`) : ''}
      </div>

      {report && !quiz && (
        <>
          {!report.saved && saveNote}
          <WeakSpots report={report} lang={lang} t={t} />
        </>
      )}

      {!quiz && canSave && (history || historyError) && (
        <section className="qz-panel" aria-labelledby="qz-history-title">
          <h3 id="qz-history-title" className="qz-h">{t('quiz.historyTitle')}</h3>
          {historyError && (
            <div className="qz-error" role="alert">
              <p>{t('quiz.historyError')}</p>
              <button type="button" className="qz-btn" onClick={loadHistory}>{t('quiz.tryAgain')}</button>
            </div>
          )}
          {history && history.total_attempts === 0 && <p className="qz-note">{t('quiz.historyEmpty')}</p>}
          {history && history.total_attempts > 0 && (
            <>
              <dl className="qz-stats">
                <div><dt>{t('quiz.best')}</dt><dd>{history.best_score}/100</dd></div>
                <div>
                  <dt>{t('quiz.change')}</dt>
                  <dd>
                    {history.improvement === null ? t('quiz.firstAttempt')
                      : history.improvement === 0 ? t('quiz.noChange') : t('quiz.points', { change: `${history.improvement > 0 ? '+' : '−'}${Math.abs(history.improvement)}` })}
                  </dd>
                </div>
                <div><dt>{t('quiz.total')}</dt><dd>{history.total_attempts}</dd></div>
              </dl>
              <ol className="qz-history">
                {history.attempts.map(a => {
                  const date = formatDate(a.finished_at, lang);
                  return (
                    <li key={a.attempt_id}>
                      <strong>{a.score}</strong>
                      <p>{a.grade.title[lang]}<small>{date}</small></p>
                      <button
                        type="button" className="qz-btn" disabled={downloading !== null}
                        aria-label={t('quiz.pdfFor', { date, score: a.score })} onClick={() => download(a.attempt_id, a.certificate_id)}
                      >
                        <Download size={16} aria-hidden="true" /> PDF
                      </button>
                    </li>
                  );
                })}
              </ol>
            </>
          )}
        </section>
      )}
    </section>
  );
};
