import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal } from '../components/ui/Modal';
import { Button } from '../components/ui/Button';
import { ListenButton } from '../voice/speech';

/** First-run guide: at most 5 steps, one for citizens and one for police and admin. Shown once, replayed from Help. */

export type GuideGroup = 'citizen' | 'staff';
export const STEPS = 5;
export const guideGroup = (role: string): GuideGroup => (role === 'citizen' ? 'citizen' : 'staff');

const seenKey = (userId: string | number, group: GuideGroup) => `threatshield_guide_seen_${group}_${userId}`;
const wasSeen = (key: string) => { try { return localStorage.getItem(key) === '1'; } catch { return true; } };
const markSeen = (key: string) => { try { localStorage.setItem(key, '1'); } catch { /* blocked: the guide may show again */ } };

interface Props {
  userId: string | number;
  role: string;
  /** Set by the Help menu to show the guide again. */
  replay: number;
}

export const OnboardingGuide: React.FC<Props> = ({ userId, role, replay }) => {
  const { t } = useTranslation();
  const group = guideGroup(role);
  const key = seenKey(userId, group);
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(1);

  // First run for this person and this guide
  useEffect(() => {
    if (!wasSeen(key)) { setStep(1); setOpen(true); }
  }, [key]);

  // Replay from the Help menu
  useEffect(() => {
    if (replay > 0) { setStep(1); setOpen(true); }
  }, [replay]);

  const close = () => { markSeen(key); setOpen(false); };
  const title = t(`guide.${group}.s${step}.title`);
  const body = t(`guide.${group}.s${step}.body`);

  return (
    <Modal isOpen={open} onClose={close} title={t('guide.title')}>
      <div className="space-y-4" role="group" aria-label={t('guide.step', { n: step, total: STEPS })}>
        <p className="text-xs font-semibold text-secondaryText">{t('guide.step', { n: step, total: STEPS })}</p>
        <div className="flex gap-1.5" aria-hidden="true">
          {Array.from({ length: STEPS }, (_, i) => (
            <span key={i} className={`h-1.5 flex-1 rounded-full ${i < step ? 'bg-[#344C38] dark:bg-[#789A80]' : 'bg-shieldBorder'}`} />
          ))}
        </div>
        <h3 className="text-lg font-bold text-primaryText">{title}</h3>
        <p className="text-sm text-primaryText leading-relaxed">{body}</p>
        <ListenButton text={`${title}. ${body}`} />
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          <Button variant="ghost" size="sm" onClick={close}>{t('guide.skip')}</Button>
          <div className="flex gap-2">
            {step > 1 && <Button variant="secondary" size="sm" onClick={() => setStep(step - 1)}>{t('guide.back')}</Button>}
            {step < STEPS
              ? <Button size="sm" onClick={() => setStep(step + 1)}>{t('guide.next')}</Button>
              : <Button size="sm" onClick={close}>{t('guide.done')}</Button>}
          </div>
        </div>
      </div>
    </Modal>
  );
};
