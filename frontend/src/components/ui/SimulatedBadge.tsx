import React from 'react';

/** Marks anything on screen that is sample data or a simulation, not a real result. */
export const SimulatedBadge: React.FC<{ className?: string }> = ({ className = '' }) => (
  <span className={`inline-flex items-center shrink-0 px-2 py-0.5 rounded-full border text-[11px] font-bold normal-case tracking-normal bg-statusYellowBg text-statusYellowText border-statusYellowBorder ${className}`}>
    SIMULATED — training data
  </span>
);
