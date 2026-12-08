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
  maxWidthClassName?: string;
  layout?: 'centered' | 'compact';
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
  maxWidthClassName = 'max-w-[28rem]',
  layout = 'centered',
  children,
}) => {
  const iconSize = layout === 'compact' ? 22 : 36;

  const getVariantStyles = () => {
    switch (variant) {
      case 'danger':
        return {
          icon: <AlertCircle className="text-rose-600" size={iconSize} />,
          btn: 'bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white',
          bg: 'bg-rose-50 ring-1 ring-inset ring-rose-200/70',
          titleColor: 'text-slate-900',
        };
      case 'success':
        return {
          icon: <CheckCircle2 className="text-emerald-600" size={iconSize} />,
          btn: 'bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white',
          bg: 'bg-emerald-50 ring-1 ring-inset ring-emerald-200/70',
          titleColor: 'text-slate-900',
        };
      case 'warning':
        return {
          icon: <AlertCircle className="text-amber-600" size={iconSize} />,
          btn: 'bg-amber-500 hover:bg-amber-600 active:bg-amber-700 text-white',
          bg: 'bg-amber-50 ring-1 ring-inset ring-amber-200/70',
          titleColor: 'text-slate-900',
        };
      default:
        return {
          icon: <HelpCircle className="text-blue-600" size={iconSize} />,
          btn: 'bg-primary hover:bg-primary-hover text-primary-contrast',
          bg: 'bg-blue-50 ring-1 ring-inset ring-blue-200/70',
          titleColor: 'text-slate-900',
        };
    }
  };

  const styles = getVariantStyles();

  const isCompact = layout === 'compact';

  const actionButtons = (
    <div
      className={
        isCompact
          ? 'flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 w-full'
          : 'grid grid-cols-1 sm:grid-cols-2 gap-3 w-full'
      }
    >
      <button
        type="button"
        disabled={loading}
        onClick={onCancel}
        className={`${
          isCompact ? 'py-2.5 px-5' : 'order-2 sm:order-1 py-2.5 px-5'
        } rounded-xl bg-white border border-slate-200/90 text-slate-700 font-semibold text-sm hover:bg-slate-50 hover:border-slate-300 active:scale-[0.985] transition-all duration-150 disabled:opacity-50`}
      >
        {cancelLabel}
      </button>
      <button
        type="button"
        onClick={onConfirm}
        disabled={loading}
        className={`${
          isCompact ? 'py-2.5 px-6' : 'order-1 sm:order-2 py-2.5 px-5'
        } rounded-xl font-semibold text-sm transition-all duration-150 active:scale-[0.985] shadow-sm flex items-center justify-center gap-2 ${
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
  );

  return (
    <ModalShell
      open={isOpen}
      onClose={loading ? undefined : onCancel}
      closeOnEscape={!loading}
      closeOnBackdrop={!loading}
      role="alertdialog"
      ariaLabel={title}
      backdropClassName="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-900/50"
      panelClassName={`bg-surface rounded-[22px] w-full ${maxWidthClassName} shadow-xl overflow-hidden border border-line relative`}
    >
      {isCompact ? (
        <div className="flex flex-col">
          <div className="px-6 pt-5 pb-4 border-b border-slate-100/90 flex items-start justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <div
                className={`w-11 h-11 rounded-2xl ${styles.bg} flex items-center justify-center shrink-0 mt-0.5`}
              >
                {styles.icon}
              </div>
              <div className="min-w-0">
                <h3 className={`text-[17px] font-bold ${styles.titleColor} tracking-tight leading-snug`}>
                  {title}
                </h3>
                <p className="text-slate-500 text-[13px] font-medium leading-relaxed mt-0.5">
                  {message}
                </p>
              </div>
            </div>
            <button
              type="button"
              aria-label="Close confirmation dialog"
              disabled={loading}
              onClick={onCancel}
              className="h-8 w-8 -mr-1 -mt-0.5 bg-slate-100/70 hover:bg-slate-200/70 rounded-full text-slate-500 hover:text-slate-700 grid place-items-center transition-all duration-150 active:scale-95 shrink-0 disabled:opacity-40"
            >
              <X size={16} />
            </button>
          </div>

          {children && <div className="px-6 py-4 text-left w-full">{children}</div>}

          <div className="px-6 py-4 bg-slate-50/70 border-t border-slate-100">
            {actionButtons}
          </div>
        </div>
      ) : (
        <>
          {/* Close Button */}
          <button
            type="button"
            aria-label="Close confirmation dialog"
            disabled={loading}
            onClick={onCancel}
            className="absolute top-4 right-4 h-8 w-8 bg-slate-100/70 hover:bg-slate-200/70 rounded-full text-slate-500 hover:text-slate-700 grid place-items-center transition-all duration-150 active:scale-95 z-10 disabled:opacity-40"
          >
            <X size={17} />
          </button>

          <div className="p-8 text-center flex flex-col items-center">
            {/* Icon Container */}
            <div
              className={`w-16 h-16 rounded-2xl ${styles.bg} flex items-center justify-center mb-5`}
            >
              {styles.icon}
            </div>

            <div className="space-y-2 mb-6 w-full">
              <h3 className={`text-2xl font-black ${styles.titleColor} tracking-tight`}>{title}</h3>
              <p className="text-slate-500 text-sm font-semibold leading-relaxed max-w-sm mx-auto">
                {message}
              </p>
              {children && <div className="mt-4 text-left w-full">{children}</div>}
            </div>

            {actionButtons}
          </div>
        </>
      )}
    </ModalShell>
  );
};

export default ConfirmModal;
