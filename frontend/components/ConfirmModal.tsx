import React from 'react';
import { AlertCircle, CheckCircle2, HelpCircle, X, RefreshCw } from 'lucide-react';
import { ModalShell } from '../motion';

export type ConfirmVariant = 'primary' | 'danger' | 'success' | 'warning';

interface ConfirmModalProps {
  isOpen: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: ConfirmVariant;
  loading?: boolean;
  children?: React.ReactNode;
}

const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  onConfirm,
  onCancel,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'primary',
  loading = false,
  children,
}) => {
  const getVariantStyles = () => {
    switch (variant) {
      case 'danger':
        return {
          icon: <AlertCircle className="text-rose-600" size={36} />,
          btn: 'bg-rose-600 hover:bg-rose-700 shadow-rose-200 text-white',
          bg: 'bg-rose-50 border-rose-100',
          titleColor: 'text-rose-900',
        };
      case 'success':
        return {
          icon: <CheckCircle2 className="text-emerald-600" size={36} />,
          btn: 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-200 text-white',
          bg: 'bg-emerald-50 border-emerald-100',
          titleColor: 'text-emerald-950',
        };
      case 'warning':
        return {
          icon: <AlertCircle className="text-amber-600" size={36} />,
          btn: 'bg-amber-500 hover:bg-amber-600 shadow-amber-200 text-white',
          bg: 'bg-amber-50 border-amber-100',
          titleColor: 'text-amber-950',
        };
      default:
        return {
          icon: <HelpCircle className="text-blue-600" size={36} />,
          btn: 'bg-systemBlue hover:bg-blue-800 shadow-blue-200 text-white',
          bg: 'bg-blue-50 border-blue-100',
          titleColor: 'text-slate-900',
        };
    }
  };

  const styles = getVariantStyles();

  return (
    <ModalShell
      open={isOpen}
      onClose={loading ? undefined : onCancel}
      closeOnEscape={!loading}
      closeOnBackdrop={!loading}
      role="alertdialog"
      ariaLabel={title}
      backdropClassName="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-900/50"
      panelClassName="bg-white rounded-2xl w-full max-w-[28rem] shadow-2xl overflow-hidden border border-slate-200 relative"
    >
      {/* Close Button */}
      <button
        type="button"
        aria-label="Close confirmation dialog"
        disabled={loading}
        onClick={onCancel}
        className="absolute top-4 right-4 p-2 bg-slate-50 hover:bg-slate-100 rounded-full text-slate-400 hover:text-slate-600 transition-colors z-10 disabled:opacity-40"
      >
        <X size={18} />
      </button>

      <div className="p-8 text-center flex flex-col items-center">
        {/* Icon Container */}
        <div
          className={`w-16 h-16 rounded-2xl ${styles.bg} border-2 border-white shadow-sm flex items-center justify-center mb-6`}
        >
          {styles.icon}
        </div>

        <div className="space-y-2 mb-8">
          <h3 className={`text-2xl font-black ${styles.titleColor} tracking-tight`}>{title}</h3>
          <p className="text-slate-500 text-sm font-semibold leading-relaxed max-w-sm mx-auto">
            {message}
          </p>
          {children && <div className="mt-4 text-left">{children}</div>}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full">
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="order-2 sm:order-1 py-2.5 px-5 rounded-xl bg-white border border-slate-200 text-slate-600 font-bold text-sm hover:bg-slate-50 hover:border-slate-300 transition-colors duration-200 disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className={`order-1 sm:order-2 py-2.5 px-5 rounded-xl font-bold text-sm transition-colors duration-200 shadow-md flex items-center justify-center gap-2 ${
              loading
                ? 'bg-slate-100 text-slate-400 cursor-not-allowed shadow-none border border-slate-200'
                : styles.btn
            }`}
          >
            {loading ? (
              <>
                <RefreshCw size={16} className="animate-spin" />
                Processing...
              </>
            ) : (
              confirmLabel
            )}
          </button>
        </div>
      </div>
    </ModalShell>
  );
};

export default ConfirmModal;
