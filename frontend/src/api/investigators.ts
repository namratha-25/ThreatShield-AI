import { useEffect, useState } from 'react';
import { apiRequest } from './client';

export interface Investigator {
  id: string;
  badge_number: string;
  full_name: string;
  role: string;
  specialization: string | null;
  designation: string | null;
  active_cases: number;
}

/** Everyone a case can be assigned to, from the user accounts. `version` reloads the list when it changes. */
export function useInvestigators(version: unknown = 0) {
  const [investigators, setInvestigators] = useState<Investigator[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    let current = true;
    apiRequest<{ investigators: Investigator[] }>('/auth/investigators')
      .then(({ investigators }) => { if (current) { setInvestigators(investigators); setError(''); } })
      .catch((err: Error) => { if (current) setError(err.message); });
    return () => { current = false; };
  }, [version]);

  return { investigators, error };
}

export const investigatorLabel = (i: Investigator, label: (value: string) => string) =>
  `${i.full_name} (${i.badge_number})${i.specialization ? ` — ${label(i.specialization)}` : ''}`;
