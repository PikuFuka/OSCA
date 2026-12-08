import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Eye,
  EyeOff,
  MapPin,
  Shield,
  User,
  Users,
  X,
} from 'lucide-react';
import { ModalShell } from '../../motion';
import Skeleton from '../../components/Skeleton';
import TransitionWrapper from '../../components/TransitionWrapper';
import { seniorsAPI } from '../../services/api';
import { ProfilePhoto } from './ProfilePhoto';
import {
  BirthdayCelebrant,
  getCelebrantAvatarColor,
  getCelebrantDisplayName,
  getCelebrantInitials,
} from './BirthdayCelebrantsSection';

interface SeniorInfoModalProps {
  senior: BirthdayCelebrant | null;
  onClose: () => void;
}

const maskValue = (val?: string | null): string => {
  if (!val) return '—';
  const trimmed = val.trim();
  if (!trimmed) return '—';
  const digits = trimmed.replace(/[^0-9]/g, '');
  if (digits.length >= 6) {
    return `${digits.slice(0, 4)}-${'*'.repeat(Math.max(2, digits.length - 6))}-${digits.slice(-2)}`;
  }
  if (trimmed.length <= 4) return '••••';
  return `${trimmed.slice(0, 2)}${'•'.repeat(Math.min(6, trimmed.length - 4))}${trimmed.slice(-2)}`;
};

const formatDateLong = (iso?: string | null): string => {
  if (!iso) return '—';
  const parts = iso.slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return iso;
  const date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return date.toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
};

const InfoCell: React.FC<{ label: string; value?: string | number | null; className?: string }> = ({
  label,
  value,
  className = '',
}) => (
  <div className={className}>
    <p className="text-[12px] font-medium text-slate-500 leading-snug">{label}</p>
    <p className="text-[15px] font-medium text-slate-900 mt-1 leading-relaxed break-words tabular-nums">
      {value || '—'}
    </p>
  </div>
);

export const SeniorInfoModal: React.FC<SeniorInfoModalProps> = ({ senior, onClose }) => {
  const [details, setDetails] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [revealSensitive, setRevealSensitive] = useState(false);

  useEffect(() => {
    if (!senior) {
      setDetails(null);
      setError(null);
      setRevealSensitive(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    setDetails(null);
    setRevealSensitive(false);

    seniorsAPI
      .getById(senior.id)
      .then((data) => {
        if (!cancelled) setDetails(data);
      })
      .catch(() => {
        if (!cancelled) setError('Could not load senior details.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [senior]);

  const displayName = senior ? getCelebrantDisplayName(senior) : '';
  const initials = senior ? getCelebrantInitials(senior) : 'SC';
  const avatarColor = getCelebrantAvatarColor(displayName, 0);
  const sexValue = details?.sex || details?.gender || senior?.sex || senior?.gender || '';
  const isMale = sexValue.toLowerCase().startsWith('m');
  const displayAge = senior?.turningAge ?? details?.age ?? senior?.age;
  const photoSrc = details?.idPhoto || senior?.idPhoto || senior?.profilePhotoPath || null;
  const oscaId = details?.oscaId || senior?.oscaId || 'N/A';

  return (
    <ModalShell
      open={Boolean(senior)}
      onClose={onClose}
      closeOnBackdrop
      ariaLabel={displayName ? `Senior information for ${displayName}` : 'Senior Information'}
      backdropClassName="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/45"
      panelClassName="bg-white w-full max-w-2xl max-h-[88vh] rounded-2xl border border-slate-200 shadow-xl flex flex-col overflow-hidden"
    >
      {senior && (
        <>
          <div className="px-6 py-5 border-b border-slate-100 flex items-start justify-between gap-4 bg-white shrink-0">
            <div className="flex items-center gap-4 min-w-0">
              {photoSrc ? (
                <div className="w-14 h-14 rounded-full overflow-hidden border border-slate-200 shrink-0">
                  <ProfilePhoto
                    src={photoSrc}
                    name={displayName}
                    fallback={
                      <div className={`w-full h-full flex items-center justify-center font-semibold text-base ${avatarColor}`}>
                        {initials}
                      </div>
                    }
                  />
                </div>
              ) : (
                <div className={`w-14 h-14 rounded-full border flex items-center justify-center font-semibold text-base shrink-0 ${avatarColor}`}>
                  {initials}
                </div>
              )}

              <div className="min-w-0">
                <h3 className="text-[18px] font-semibold text-slate-900 leading-snug break-words">
                  {displayName}
                </h3>
                <div className="flex flex-wrap items-center gap-2 mt-1.5">
                  <span className="text-[13px] font-medium text-slate-600 tabular-nums">
                    OSCA #{oscaId}
                  </span>
                  {displayAge !== null && displayAge !== undefined && (
                    <span className="px-2.5 py-0.5 rounded-full text-[12px] font-semibold bg-amber-50 border border-amber-200/80 text-amber-800 tabular-nums">
                      {displayAge} yrs
                    </span>
                  )}
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[12px] font-semibold border ${
                      isMale
                        ? 'bg-blue-50 border-blue-200/80 text-blue-700'
                        : 'bg-rose-50 border-rose-200/80 text-rose-700'
                    }`}
                  >
                    {isMale ? 'Male' : 'Female'}
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close senior information"
              className="p-2 rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors shrink-0"
            >
              <X size={18} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-6 bg-slate-50/40">
            <TransitionWrapper
              isLoading={loading}
              animateContent={false}
              subtleRise
              skeleton={
                <div className="space-y-4" aria-hidden="true">
                  <div className="grid grid-cols-2 gap-4 bg-white rounded-2xl border border-slate-200 p-5">
                    {Array.from({ length: 4 }).map((_, i) => (
                      <div key={i} className="space-y-2">
                        <Skeleton.Text className="h-3 w-20" />
                        <Skeleton.Text className="h-4 w-32" />
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-4 bg-white rounded-2xl border border-slate-200 p-5">
                    {Array.from({ length: 4 }).map((_, i) => (
                      <div key={i} className="space-y-2">
                        <Skeleton.Text className="h-3 w-24" />
                        <Skeleton.Text className="h-4 w-36" />
                      </div>
                    ))}
                  </div>
                </div>
              }
            >
              <div className="space-y-6">
                {error ? (
                  <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
                    <AlertCircle size={26} className="mx-auto text-rose-500 mb-2" />
                    <p className="text-[14px] font-medium text-slate-700">{error}</p>
                  </div>
                ) : (
                  <>
                    {senior.isLeapDayObservedOnFeb28 && (
                      <p className="px-4 py-3 rounded-xl bg-blue-50/70 border border-blue-200/70 text-[13px] font-medium text-slate-700">
                        Born February 29 — observed on February 28 in non-leap years.
                      </p>
                    )}

                    <section className="bg-white rounded-2xl border border-slate-200 p-5">
                      <h4 className="flex items-center gap-2 text-[13px] font-semibold text-slate-800 mb-4 pb-3 border-b border-slate-100">
                        <User size={14} className="text-systemBlue" />
                        Personal Information
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <InfoCell label="Date of Birth" value={formatDateLong(details?.dateOfBirth)} />
                        <InfoCell label="Place of Birth" value={details?.placeOfBirth} />
                        <InfoCell label="Pension Status" value={details?.pensionStatus || 'None'} />
                        <InfoCell label="Date Joined" value={details?.joinedDate} />
                      </div>
                    </section>

                    <section className="bg-white rounded-2xl border border-slate-200 p-5">
                      <div className="flex items-center justify-between gap-2 mb-4 pb-3 border-b border-slate-100">
                        <h4 className="flex items-center gap-2 text-[13px] font-semibold text-slate-800">
                          <MapPin size={14} className="text-systemBlue" />
                          Location &amp; Contact
                        </h4>
                    <button
                      type="button"
                      onClick={() => setRevealSensitive((v) => !v)}
                      className="inline-flex items-center gap-1.5 text-[13px] font-medium text-systemBlue hover:underline transition-colors"
                    >
                      {revealSensitive ? <EyeOff size={14} /> : <Eye size={14} />}
                      <span>{revealSensitive ? 'Mask details' : 'Reveal details'}</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <InfoCell label="Barangay" value={details?.barangay || senior.barangay} />
                    <InfoCell
                      label="Contact Number"
                      value={
                        details?.contactNumber
                          ? revealSensitive
                            ? details.contactNumber
                            : maskValue(details.contactNumber)
                          : senior.maskedContact || '—'
                      }
                    />
                    <InfoCell
                      label="Street Address"
                      className="sm:col-span-2"
                      value={
                        details?.streetAddress
                          ? revealSensitive
                            ? details.streetAddress
                            : 'Masked'
                          : '—'
                      }
                    />
                    <InfoCell label="Emergency Contact" value={details?.emergencyName} />
                    <InfoCell
                      label="Emergency Number"
                      value={
                        details?.emergencyContact
                          ? revealSensitive
                            ? details.emergencyContact
                            : maskValue(details.emergencyContact)
                          : '—'
                      }
                    />
                  </div>
                </section>

                    {(details?.rrn || details?.nationalId || details?.communityTaxNumber) && (
                      <section className="bg-white rounded-2xl border border-slate-200 p-5">
                        <h4 className="flex items-center gap-2 text-[13px] font-semibold text-slate-800 mb-4 pb-3 border-b border-slate-100">
                          <Shield size={14} className="text-systemBlue" />
                          Identification
                        </h4>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                          <InfoCell
                            label="RRN"
                            value={details?.rrn ? (revealSensitive ? details.rrn : maskValue(details.rrn)) : '—'}
                          />
                          <InfoCell
                            label="National ID"
                            value={details?.nationalId ? (revealSensitive ? details.nationalId : maskValue(details.nationalId)) : '—'}
                          />
                          <InfoCell
                            label="Community Tax No."
                            value={details?.communityTaxNumber ? (revealSensitive ? details.communityTaxNumber : maskValue(details.communityTaxNumber)) : '—'}
                          />
                        </div>
                      </section>
                    )}

                    {Array.isArray(details?.familyMembers) && details.familyMembers.length > 0 && (
                      <section className="bg-white rounded-2xl border border-slate-200 p-5">
                        <h4 className="flex items-center justify-between text-[13px] font-semibold text-slate-800 mb-3 pb-3 border-b border-slate-100">
                          <span className="inline-flex items-center gap-2">
                            <Users size={14} className="text-systemBlue" />
                            Family Members
                          </span>
                          <span className="text-[12px] font-medium text-slate-500 tabular-nums">
                            {details.familyMembers.length}
                          </span>
                        </h4>
                        <div className="divide-y divide-slate-100">
                          {details.familyMembers.map((member: any, idx: number) => (
                            <div key={idx} className="py-3 flex items-center justify-between gap-3">
                              <div className="min-w-0">
                                <p className="text-[15px] font-medium text-slate-900 truncate">{member.name}</p>
                                <p className="text-[13px] text-slate-500">
                                  {[member.age ? `${member.age} yrs` : null, member.occupation || null]
                                    .filter(Boolean)
                                    .join(' · ') || '—'}
                                </p>
                              </div>
                              <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[12px] font-medium shrink-0">
                                {member.relationship || 'Family'}
                              </span>
                            </div>
                          ))}
                        </div>
                      </section>
                    )}
                  </>
                )}
              </div>
            </TransitionWrapper>
          </div>

          <div className="px-6 py-4 border-t border-slate-100 bg-white flex items-center justify-end shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[13px] font-medium transition-colors"
            >
              Close
            </button>
          </div>
        </>
      )}
    </ModalShell>
  );
};

export default SeniorInfoModal;
