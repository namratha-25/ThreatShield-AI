import React, { useId } from 'react';
import { useTranslation } from 'react-i18next';

type Props = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'className'> & { file: File | null };

/** A file input with its own text: the browser's "Choose file" follows the browser's language, not the app's. */
export const FilePicker = React.forwardRef<HTMLInputElement, Props>(({ id, file, ...rest }, ref) => {
  const { t } = useTranslation();
  const ownId = useId();
  const inputId = id ?? ownId;
  return (
    <div className="relative w-full min-w-0 flex items-center gap-3 p-1 rounded border border-shieldBorder bg-cardBg text-xs text-secondaryText focus-within:ring-2 focus-within:ring-forestGreen">
      <input
        {...rest} ref={ref} id={inputId} type="file" aria-describedby={`${inputId}-name`}
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
      />
      <span aria-hidden="true" className="shrink-0 px-4 py-2.5 rounded bg-secondaryBg border border-shieldBorder text-primaryText font-semibold">{t('btn.chooseFile')}</span>
      <span id={`${inputId}-name`} className="min-w-0 truncate">{file?.name || t('btn.noFileChosen')}</span>
    </div>
  );
});
