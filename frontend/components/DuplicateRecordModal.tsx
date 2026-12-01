import React, { useState } from 'react';
import { AlertCircle, Trash2, CheckCircle2 } from 'lucide-react';
import { CurrentUser } from '../types';
import { seniorsAPI } from '../services/api';
import ConfirmModal from './ConfirmModal';
import { ModalShell } from '../motion';

interface DuplicateRecordModalProps {
  isOpen: boolean;
  duplicateData: any;
  formData: any;
  files?: { [key: string]: File | null };
  currentUser?: CurrentUser;
  notify: (message: string, type: 'success' | 'error' | 'warning' | 'info') => void;
  onClose: () => void;
  onDeleted?: () => void;
  onMerged?: () => void;
}

const FIELDS: { key: string; label: string; getExisting: (r: any) => string; getSubmitted: (f: any) => string }[] = [
  { key: 'name', label: 'Full Name', getExisting: (r) => [r?.lastName, r?.firstName, r?.middleName, r?.extensionName].filter(Boolean).join(' '), getSubmitted: (f) => [f?.lastName, f?.firstName, f?.middleName, f?.extensionName].filter(Boolean).join(' ') },
  { key: 'dateOfBirth', label: 'Date of Birth', getExisting: (r) => r?.dateOfBirth || r?.date_of_birth || '', getSubmitted: (f) => f?.dateOfBirth || '' },
  { key: 'age', label: 'Age', getExisting: (r) => (r?.age ?? '').toString(), getSubmitted: (f) => (f?.age ?? '').toString() },
  { key: 'gender', label: 'Gender', getExisting: (r) => r?.gender || r?.sex || '', getSubmitted: (f) => f?.sex || '' },
  { key: 'placeOfBirth', label: 'Place of Birth', getExisting: (r) => r?.placeOfBirth || r?.place_of_birth || '', getSubmitted: (f) => f?.placeOfBirth || '' },
  { key: 'pensionStatus', label: 'Pension Status', getExisting: (r) => r?.pensionStatus || r?.pension_status || '', getSubmitted: (f) => f?.pensionStatus || '' },
  { key: 'barangay', label: 'Barangay', getExisting: (r) => r?.barangay || '', getSubmitted: (f) => f?.barangay || '' },
  { key: 'streetAddress', label: 'Street Address', getExisting: (r) => r?.streetAddress || r?.street_address || '', getSubmitted: (f) => f?.streetAddress || '' },
  { key: 'contactNumber', label: 'Contact Number', getExisting: (r) => r?.contactNumber || r?.contact_number || '', getSubmitted: (f) => f?.contactNumber || '' },
  { key: 'rrn', label: 'RRN', getExisting: (r) => r?.rrn || '', getSubmitted: (f) => f?.rrn || '' },
  { key: 'nationalId', label: 'National ID', getExisting: (r) => r?.nationalId || r?.national_id || '', getSubmitted: (f) => f?.nationalId || '' },
  { key: 'mothersMaidenName', label: "Mother's Maiden Name", getExisting: (r) => r?.mothersMaidenName || r?.mothers_maiden_name || '', getSubmitted: (f) => f?.mothersMaidenName || '' },
  { key: 'communityTaxNumber', label: 'Community Tax No.', getExisting: (r) => r?.communityTaxNumber || r?.community_tax_number || '', getSubmitted: (f) => f?.communityTaxNumber || '' },
  { key: 'issuedOn', label: 'Issued On', getExisting: (r) => r?.issuedOn || r?.issued_on || '', getSubmitted: (f) => f?.issuedOn || '' },
  { key: 'issuedAt', label: 'Issued At', getExisting: (r) => r?.issuedAt || r?.issued_at || '', getSubmitted: (f) => f?.issuedAt || '' },
  { key: 'emergencyName', label: 'Emergency Contact Name', getExisting: (r) => r?.emergencyName || r?.emergency_name || '', getSubmitted: (f) => f?.emergencyName || '' },
  { key: 'emergencyContact', label: 'Emergency Contact No.', getExisting: (r) => r?.emergencyContact || r?.emergency_contact || '', getSubmitted: (f) => f?.emergencyContact || '' },
];

const norm = (v: any) => String(v ?? '').trim().toLowerCase();

const DuplicateRecordModal: React.FC<DuplicateRecordModalProps> = ({
  isOpen,
  duplicateData,
  formData,
  files,
  currentUser,
  notify,
  onClose,
  onDeleted,
  onMerged,
}) => {
  const [isConfirmDeleteOpen, setIsConfirmDeleteOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isConfirmMergeOpen, setIsConfirmMergeOpen] = useState(false);
  const [isMerging, setIsMerging] = useState(false);

  const open = Boolean(isOpen && duplicateData);
  const existing = duplicateData?.existing || {};
  const submitted = duplicateData?.submitted || formData || {};

  const existingId = existing.recordId || existing.id || existing.oscaId || existing.osca_id || '';
  const submittedId = submitted.oscaId || submitted.osca_id || 'Assigned upon approval';

  const isAdmin = currentUser?.role === 'Admin';
  const busy = isDeleting || isMerging;

  const handleDeleteExisting = async () => {
    setIsConfirmDeleteOpen(false);
    setIsDeleting(true);
    try {
      await seniorsAPI.delete(existingId);
      notify('The existing duplicate record was deleted successfully.', 'success');
      onDeleted?.();
      onClose();
    } catch (error: any) {
      console.error(error);
      notify('Failed to delete the existing record. Please try again.', 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleMergeExisting = async () => {
    setIsConfirmMergeOpen(false);
    setIsMerging(true);
    try {
      const mergeData: any = { ...formData };
      delete mergeData.confirmPassword;
      delete mergeData.password;
      // Preserve the existing record's OSCA ID during a merge.
      delete mergeData.oscaId;
      delete mergeData.osca_id;
      delete mergeData.id;
      const filesToUpload: { [key: string]: File } = {};
      if (files) {
        Object.entries(files).forEach(([key, val]) => {
          if (val instanceof File) filesToUpload[key] = val;
        });
      }
      await seniorsAPI.update(existingId, mergeData, filesToUpload);
      notify('Submitted information merged into the existing record.', 'success');
      onMerged?.();
      onClose();
    } catch (error: any) {
      console.error(error);
      notify('Failed to merge into the existing record. Please try again.', 'error');
    } finally {
      setIsMerging(false);
    }
  };

  return (
    <>
      <ModalShell
        open={open}
        onClose={busy ? undefined : onClose}
        closeOnEscape={!busy}
        closeOnBackdrop={!busy}
        ariaLabel="Duplicate record detected"
        backdropClassName="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-slate-950/60"
        panelClassName="bg-white rounded-[28px] w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden border border-slate-200/60 shadow-[0_30px_90px_-20px_rgba(15,23,42,0.4)]"
      >
        {duplicateData && (
          <>
            {/* Header */}
            <div className="px-8 py-6 border-b border-slate-100 flex items-center gap-4 bg-gradient-to-b from-white to-slate-50/60">
              <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-100 text-amber-500 flex items-center justify-center shadow-sm">
                <AlertCircle size={22} strokeWidth={2} />
              </div>
              <div className="flex-1">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-500 mb-0.5">
                  Potential duplicate
                </p>
                <h3 className="text-xl font-semibold tracking-tight text-slate-900">
                  Duplicate record detected
                </h3>
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto no-scrollbar px-8 py-7 space-y-7 bg-white">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Existing record card */}
                <div className="rounded-2xl border border-blue-100 bg-gradient-to-b from-blue-50/40 to-white p-6 shadow-sm">
                  <div className="flex items-center justify-between mb-6">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-blue-500">
                        Existing record
                      </p>
                      <p className="text-2xl font-semibold text-slate-900 font-mono tracking-wide mt-1.5">
                        {existing.oscaId || existing.osca_id || existing.id || 'N/A'}
                      </p>
                    </div>
                    <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center">
                      <span className="text-xs font-bold">E</span>
                    </div>
                  </div>
                  <div className="space-y-3.5">
                    {FIELDS.map((field) => {
                      const a = field.getExisting(existing);
                      const b = field.getSubmitted(submitted);
                      const differ = norm(a) !== '' && norm(b) !== '' && norm(a) !== norm(b);
                      return (
                        <div
                          key={field.key}
                          className={`rounded-xl px-3 py-2.5 transition-colors ${
                            differ ? 'bg-rose-50/70' : 'bg-transparent'
                          }`}
                        >
                          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                            {field.label}
                          </p>
                          <p className={`text-sm font-medium mt-0.5 ${differ ? 'text-rose-700' : 'text-slate-800'}`}>
                            {a || <span className="text-slate-300">—</span>}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* New submission card */}
                <div className="rounded-2xl border border-emerald-100 bg-gradient-to-b from-emerald-50/40 to-white p-6 shadow-sm">
                  <div className="flex items-center justify-between mb-6">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-emerald-500">
                        New submission
                      </p>
                      <p className="text-2xl font-semibold text-slate-900 font-mono tracking-wide mt-1.5">
                        {submittedId}
                      </p>
                    </div>
                    <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center">
                      <span className="text-xs font-bold">N</span>
                    </div>
                  </div>
                  <div className="space-y-3.5">
                    {FIELDS.map((field) => {
                      const a = field.getExisting(existing);
                      const b = field.getSubmitted(submitted);
                      const differ = norm(a) !== '' && norm(b) !== '' && norm(a) !== norm(b);
                      return (
                        <div
                          key={field.key}
                          className={`rounded-xl px-3 py-2.5 transition-colors ${
                            differ ? 'bg-rose-50/70' : 'bg-transparent'
                          }`}
                        >
                          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                            {field.label}
                          </p>
                          <p className={`text-sm font-medium mt-0.5 ${differ ? 'text-rose-700' : 'text-slate-800'}`}>
                            {b || <span className="text-slate-300">—</span>}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-6 text-xs text-slate-400">
                <span className="inline-flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" /> Match
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-400" /> Different
                </span>
              </div>
            </div>

            {/* Footer */}
            <div className="px-8 py-5 border-t border-slate-100 flex items-center justify-between gap-3 bg-slate-50/50">
              <button
                type="button"
                onClick={onClose}
                disabled={busy}
                className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <div className="flex items-center gap-3">
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setIsConfirmMergeOpen(true)}
                    disabled={busy}
                    className="px-5 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-sm transition-colors flex items-center gap-2 disabled:opacity-50"
                  >
                    {isMerging ? (
                      <span className="animate-spin inline-block w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full" />
                    ) : (
                      <CheckCircle2 size={14} />
                    )}
                    Merge to existing
                  </button>
                )}
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setIsConfirmDeleteOpen(true)}
                    disabled={busy}
                    className="px-6 py-2.5 text-sm font-medium text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-sm transition-colors flex items-center gap-2 disabled:opacity-50"
                  >
                    {isDeleting ? (
                      <span className="animate-spin inline-block w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full" />
                    ) : (
                      <Trash2 size={14} />
                    )}
                    Delete existing
                  </button>
                )}
              </div>
            </div>
          </>
        )}
      </ModalShell>

      <ConfirmModal
        isOpen={isConfirmDeleteOpen}
        title="Delete existing record?"
        message={`This will permanently delete the existing senior record (ID: ${existing.oscaId || existing.osca_id || existing.id}). This action cannot be undone.`}
        variant="danger"
        confirmLabel="Delete"
        cancelLabel="Cancel"
        loading={isDeleting}
        onConfirm={handleDeleteExisting}
        onCancel={() => setIsConfirmDeleteOpen(false)}
      />

      <ConfirmModal
        isOpen={isConfirmMergeOpen}
        title="Merge into existing record?"
        message={`This will update the existing senior record (ID: ${existing.oscaId || existing.osca_id || existing.id}) with the submitted information.`}
        variant="primary"
        confirmLabel="Merge"
        cancelLabel="Cancel"
        loading={isMerging}
        onConfirm={handleMergeExisting}
        onCancel={() => setIsConfirmMergeOpen(false)}
      />
    </>
  );
};

export default DuplicateRecordModal;
