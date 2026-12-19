import React from 'react';

/** Text in which **two stars** mark the bold parts, so that a translation can put them anywhere in the sentence. */
export const Rich: React.FC<{ text: string }> = ({ text }) => (
  <>{text.split('**').map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part))}</>
);
