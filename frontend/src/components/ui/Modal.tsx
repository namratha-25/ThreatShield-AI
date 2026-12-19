import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}

export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  children,
}) => {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
      document.body.style.overflow = 'hidden';
    }
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = 'unset';
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  // Rendered in <body>: inside the blurred top bar, "fixed" would mean the bar and the top would be cut off.
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-primaryText/40 backdrop-blur-sm">
      <div className="bg-cardBg border border-shieldBorder w-full max-w-xl rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between px-6 py-4 border-b border-shieldBorder bg-secondaryBg">
          <h3 className="text-lg font-semibold text-primaryText flex items-center gap-2">
            {title}
          </h3>
          <button
            onClick={onClose}
            className="text-secondaryText hover:text-primaryText p-1 rounded-lg hover:bg-cardBg transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 max-h-[80vh] overflow-y-auto bg-cardBg">
          {children}
        </div>
      </div>
    </div>,
    document.body
  );
};
