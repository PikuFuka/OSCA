const filterPhoneNumber = (val: string) => {
  const cleaned = val.replace(/[^0-9\-]/g, '');
  let digitCount = 0;
  let result = '';
  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (ch >= '0' && ch <= '9') {
      if (digitCount < 11) {
        digitCount++;
        result += ch;
      }
    } else if (ch === '-') {
      if (digitCount < 11 && result.length > 0 && !result.endsWith('-')) {
        result += ch;
      }
    }
  }
  return result;
};


import React, { useState, useRef, useMemo, useEffect, useCallback } from 'react';
import TransitionWrapper from './TransitionWrapper';
import Skeleton from './Skeleton';
import { RegistrySkeleton } from './skeletons';
import { ModalShell, Popover } from '../motion';
import { Search, Edit2, Award, MapPin, X, User, Users, Calendar, Home, CreditCard, Phone, HeartPulse, IdCard, Trash2, UserX, Camera, Upload, Printer, RotateCw, QrCode, ArrowLeft, Move, Loader2, Save, Eye, FileText, FileCheck, Clock, Edit2Icon, ChevronLeft, ChevronRight, Filter, ArrowUpDown, FileSpreadsheet } from 'lucide-react';
import { SeniorCitizen, CurrentUser, INITIAL_ID_CONFIG, ViewType } from '../types';
import { seniorsAPI, activityLogsAPI, reportsAPI } from '../services/api';
import { useOptionalBackgroundTasks } from '../context/BackgroundTasksContext';
import { useBarangays } from '../hooks/useBarangays';
import { ProfilePhoto } from '../shared/components/ProfilePhoto';
import { AvailableOscaIdPicker } from '../shared/components/AvailableOscaIdPicker';
import { IdPrintPair, ID_CARD_PRINT_CSS, ID_PRINT_PAGE_CSS } from '../features/registry/print/IdCardPrint';
import ConfirmModal from './ConfirmModal';
import SeniorHistorySection from '../features/registry/history/SeniorHistorySection';
import {
  getExtensionSelectOptions,
  inferExtensionName,
  normalizeExtensionName,
  stripEmbeddedExtensionSuffix,
} from '../features/registry/utils/extensionName';
import {
  TableHeadCell,
  TableAvatar,
  StatusPill,
  CategoryPill,
  TableActionButton,
  EmptyTableRow,
  ShowingText,
  PageJump,
  scrollMainToTop,
} from './Table';

// Initial draggable positions from shared config
const initialTextPositions = INITIAL_ID_CONFIG;
const DEFAULT_CAMERA_ZOOM = 1.25;
const MIN_CAMERA_ZOOM = 1;
const MAX_CAMERA_ZOOM = 2.5;
const CAMERA_ZOOM_STEP = 0.05;
const PHOTO_PROCESS_MAX_DIMENSION = 1080;
const MASK_MIN_CONFIDENCE = 0.01;
const MASK_MAX_CONFIDENCE = 0.99;
const MASK_BLUR_PX = 3;
const MASK_EROSION_RADIUS = 1;
const TEMPORAL_MASK_BLEND = 0.7;
const PHOTO_ENHANCEMENT_FILTER = 'brightness(1.2) contrast(1.2) clarity(2)';

type SegmentationFrame = {
  compositedCanvas: HTMLCanvasElement;
};

// We will return the segmentation instance itself since we are doing live video stream.
let selfieSegmentationLoader: Promise<any> | null = null;

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));

const smoothstep = (edge0: number, edge1: number, x: number) => {
  const t = clamp01((x - edge0) / Math.max(1e-5, edge1 - edge0));
  return t * t * (3 - 2 * t);
};

const erodeAlphaMask = (
  source: Uint8ClampedArray,
  width: number,
  height: number,
  radius: number
) => {
  if (radius <= 0) {
    return source;
  }

  const output = new Uint8ClampedArray(source.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let minAlpha = 255;

      const startY = Math.max(0, y - radius);
      const endY = Math.min(height - 1, y + radius);
      const startX = Math.max(0, x - radius);
      const endX = Math.min(width - 1, x + radius);

      for (let ky = startY; ky <= endY; ky++) {
        for (let kx = startX; kx <= endX; kx++) {
          const neighbor = source[ky * width + kx];
          if (neighbor < minAlpha) {
            minAlpha = neighbor;
          }
        }
      }

      output[y * width + x] = minAlpha;
    }
  }

  return output;
};

const getSelfieSegmentationInstance = async () => {
  if (!selfieSegmentationLoader) {
    selfieSegmentationLoader = import('@mediapipe/selfie_segmentation').then(async mod => {
      const selfieSegmentation = new mod.SelfieSegmentation({
        locateFile: (file) => `${import.meta.env.BASE_URL}mediapipe/selfie_segmentation/${file}`
      });

      selfieSegmentation.setOptions({
        modelSelection: 0,
        selfieMode: true
      });

      await selfieSegmentation.initialize();
      return selfieSegmentation;
    });
  }
  return selfieSegmentationLoader;
};

const DraggableLabel = ({ 
  id, 
  text, 
  config, 
  updateConfig, 
  isSelected, 
  setSelected,
  className = ""
}: { 
  id: string, 
  text: string, 
  config: { x: number, y: number, fontSize: number }, 
  updateConfig: (id: string, newConfig: any) => void,
  isSelected: boolean,
  setSelected: (id: string | null) => void,
  className?: string
}) => {
  const handleMouseDown = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    setSelected(id);
    
    const startX = e.clientX;
    const startY = e.clientY;
    const initialX = config.x;
    const initialY = config.y;

    const handleMouseMove = (moveEvent: MouseEvent) => {
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;
      updateConfig(id, { ...config, x: initialX + dx, y: initialY + dy });
    };

    const handleMouseUp = () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  };
  
  const handleWheel = (e: React.WheelEvent) => {
    if (isSelected) {
        e.stopPropagation();
        // Prevent default zoom behavior if possible, though passive listeners limits this
        const delta = e.deltaY > 0 ? -1 : 1;
        updateConfig(id, { ...config, fontSize: Math.max(8, config.fontSize + delta) });
    }
  }

  return (
    <div 
      className={`absolute cursor-move select-none whitespace-nowrap leading-none ${isSelected ? 'ring-1 ring-blue-500 bg-blue-500/10 z-50' : 'z-20'} ${className}`}
      style={{ 
        left: config.x, 
        top: config.y, 
        fontSize: config.fontSize,
      }}
      onMouseDown={handleMouseDown}
      onClick={(e) => e.stopPropagation()}
      onWheel={handleWheel}
      title="Drag to move, Scroll/Wheel to resize text"
    >
      {text}
      {isSelected && <Move size={10} className="absolute -top-3 -right-3 text-blue-500" />}
    </div>
  );
};


interface RegistryProps {
  currentUser: CurrentUser;
  notify: (message: string, type: 'success' | 'error' | 'warning' | 'info') => void;
  setView?: (view: ViewType) => void;
  initialMemberId?: string | null;
  onMemberModalChange?: (memberId: string | null) => void;
}

const StaticLabel = ({ 
  text, 
  config, 
  className = ""
}: { 
  text: string, 
  config: { x: number, y: number, fontSize: number }, 
  className?: string
}) => (
  <div 
    className={`absolute select-none whitespace-nowrap leading-none z-20 ${className}`}
    style={{ 
      left: config.x, 
      top: config.y, 
      fontSize: config.fontSize,
    }}
  >
    {text}
  </div>
);

const InfoField = ({ label, value, className = "" }: { label: string, value: string, className?: string }) => (
  <div className={className}>
    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">{label}</p>
    <p className="font-bold text-slate-800 text-sm md:text-base">{value || 'N/A'}</p>
  </div>
);

const ProfileDetail = React.memo(({ icon: Icon, label, value, colorClass = "text-slate-800" }: any) => (
  <div className="flex items-start gap-3 p-4 bg-slate-50 rounded-2xl border border-slate-100 hover:border-blue-100 transition-colors">
    <div className="mt-0.5 text-slate-400"><Icon size={18} /></div>
    <div>
      <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1">{label}</p>
      <p className={`text-base font-bold ${colorClass}`}>{value}</p>
    </div>
  </div>
));

const getMemberOscaId = (senior: any) => {
  return senior?.oscaId || senior?.osca_id || senior?.id || '';
};

const getDisplayCategory = (status: string) => {
  if (!status) return 'Indigent';
  const s = status.toLowerCase();
  if (s.includes('national') || s === 'social pensioner') return 'National';
  if (s.includes('local')) return 'Local';
  if (s.includes('pensioner') && !s.includes('social')) return 'Pensioner';
  if (s === 'none') return 'None';
  if (s.includes('indigent')) return 'Indigent';
  return 'None';
};

const formatIdDisplayName = (senior: SeniorCitizen) => {
  if (!senior) return '';
  const lastName = (senior.lastName || (senior as any).last_name)?.trim() || '';
  const firstName = (senior.firstName || (senior as any).first_name)?.trim() || '';
  const middleName = (senior.middleName || (senior as any).middle_name)?.trim() || '';
  const extensionName = (senior.extensionName || (senior as any).extension_name)?.trim() || '';

  const orderedName = [
    lastName ? `${lastName},` : '',
    firstName,
    extensionName,
    middleName,
  ].filter(Boolean).join(' ');

  if (orderedName) return orderedName;

  if (senior.name) {
    if (extensionName && !senior.name.toLowerCase().includes(extensionName.toLowerCase())) {
      return `${senior.name} ${extensionName}`.trim();
    }
    return senior.name;
  }

  return '';
};

const getMemberDisplayName = (senior: SeniorCitizen) => {
  if (!senior) return '';
  const ext = (senior.extensionName || (senior as any).extension_name)?.trim() || '';
  if (senior.name) {
    if (ext && !senior.name.toLowerCase().includes(ext.toLowerCase())) {
      return `${senior.name} ${ext}`.trim();
    }
    return senior.name;
  }
  return formatIdDisplayName(senior);
};

interface MemberTableRowProps {
  senior: SeniorCitizen;
  canGenerateID: boolean;
  isAdmin: boolean;
  onView: (senior: SeniorCitizen) => void;
  onEdit: (senior: SeniorCitizen) => void;
  onGenerateId: (senior: SeniorCitizen) => void;
  onDecease: (senior: SeniorCitizen) => void;
  onDelete: (senior: SeniorCitizen) => void;
}

const MemberTableRow: React.FC<MemberTableRowProps> = React.memo(({
  senior,
  canGenerateID,
  isAdmin,
  onView,
  onEdit,
  onGenerateId,
  onDecease,
  onDelete,
}) => {
  const displayName = getMemberDisplayName(senior);
  const formattedUpdated = useMemo(
    () =>
      senior.updatedAt
        ? new Date(senior.updatedAt).toLocaleString('en-US', {
            month: 'short',
            day: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          })
        : 'N/A',
    [senior.updatedAt]
  );

  return (
    <tr
      className="group hover:bg-slate-50/60 transition-colors cursor-pointer"
      onClick={() => onView(senior)}
    >
      {/* Identity */}
      <td className="px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="relative shrink-0">
            <TableAvatar name={displayName} photo={senior.idPhoto} />
            <span className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-white ${
              senior.status === 'Active' ? 'bg-emerald-500' :
              senior.status === 'Pending' ? 'bg-amber-500' :
              'bg-slate-400'
            }`} />
          </div>
          <div className="min-w-0">
            <p className="text-[13px] font-bold text-slate-900 leading-tight truncate uppercase group-hover:text-systemBlue transition-colors">{displayName}</p>
            <p className="text-[11px] font-medium text-slate-400 tracking-wider mt-0.5 truncate tabular-nums">{getMemberOscaId(senior)}</p>
          </div>
        </div>
      </td>

      {/* Age / Locality */}
      <td className="px-5 py-4 text-center">
        <div className="flex flex-col items-center">
          <span className="text-[13px] font-bold text-slate-800 tabular-nums">{senior.age} yrs</span>
          <span className="flex items-center gap-1 text-[10px] text-slate-400 font-bold uppercase tracking-wider mt-0.5 truncate"><MapPin size={11} className="shrink-0" />Brgy. {senior.barangay}</span>
        </div>
      </td>

      {/* Category */}
      <td className="px-5 py-4">
        <div className="flex items-center justify-center">
          <CategoryPill label={getDisplayCategory(senior.pensionStatus)} />
        </div>
      </td>

      {/* Status */}
      <td className="px-5 py-4">
        <div className="flex items-center justify-center">
          <StatusPill status={senior.status} />
        </div>
      </td>

      {/* Modified */}
      <td className="px-5 py-4 text-center">
        <p className="text-[11px] font-medium text-slate-500 tabular-nums">{formattedUpdated}</p>
      </td>

      {/* Actions */}
      <td className="px-6 py-4 text-right">
        <div className="flex items-center justify-end gap-2" onClick={(e) => e.stopPropagation()}>
          <TableActionButton
            title="Inspect Details"
            tone="view"
            size="md"
            onClick={(e) => { e.stopPropagation(); onView(senior); }}
          >
            <Eye size={16} strokeWidth={2.5} />
          </TableActionButton>

          {canGenerateID && (
            <TableActionButton
              title="Edit Record"
              tone="neutral"
              size="md"
              onClick={(e) => { e.stopPropagation(); onEdit(senior); }}
            >
              <Edit2 size={16} strokeWidth={2.5} />
            </TableActionButton>
          )}

          {canGenerateID && (
            <TableActionButton
              title={senior.status === 'Active' ? "Generate ID" : "Approval Restricted"}
              tone="success"
              size="md"
              disabled={senior.status !== 'Active'}
              onClick={(e) => { e.stopPropagation(); onGenerateId(senior); }}
            >
              <IdCard size={16} strokeWidth={2.5} />
            </TableActionButton>
          )}

          {isAdmin && (
            <>
              {senior.status !== 'Deceased' && (
                <TableActionButton
                  title="Mark as Deceased"
                  tone="warning"
                  size="md"
                  onClick={(e) => { e.stopPropagation(); onDecease(senior); }}
                >
                  <UserX size={16} strokeWidth={2.5} />
                </TableActionButton>
              )}
              <TableActionButton
                title="Delete Member"
                tone="danger"
                size="md"
                onClick={(e) => { e.stopPropagation(); onDelete(senior); }}
              >
                <Trash2 size={16} strokeWidth={2.5} />
              </TableActionButton>
            </>
          )}
        </div>
      </td>
    </tr>
  );
});

const MemberRegistry: React.FC<RegistryProps> = ({
  currentUser,
  notify,
  setView,
  initialMemberId,
  onMemberModalChange,
}) => {
  const backgroundTasks = useOptionalBackgroundTasks();
  const [seniors, setSeniors] = useState<SeniorCitizen[]>([]);
  const barangays = useBarangays();
  const [loading, setLoading] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [filterBarangay, setFilterBarangay] = useState('All Barangays');
  const [filterCategory, setFilterCategory] = useState('All Categories');
  const [ageMin, setAgeMin] = useState('');
  const [ageMax, setAgeMax] = useState('');
  const [debouncedAgeMin, setDebouncedAgeMin] = useState('');
  const [debouncedAgeMax, setDebouncedAgeMax] = useState('');
  const [sortValue, setSortValue] = useState('last_name:asc');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [isExporting, setIsExporting] = useState(false);
  const [selectedSenior, setSelectedSenior] = useState<SeniorCitizen | null>(null);
  const [editFormData, setEditFormData] = useState<Partial<SeniorCitizen>>({});

  const abortRef = React.useRef<AbortController | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [hasInitialLoaded, setHasInitialLoaded] = useState(false);

  // Fetch seniors from API — stale-while-revalidate + abort for fast search
  // Skeleton is shown only on first load; fast search (abort/cache) activates after
  const fetchSeniors = async (background = false, fresh = false) => {
    // Cancel previous in-flight search only after initial load (fast path)
    if (hasInitialLoaded && abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    if (hasInitialLoaded) abortRef.current = controller;

    const isInitial = !hasInitialLoaded && seniors.length === 0 && !background;
    if (isInitial) setLoading(true);
    else if (!background && hasInitialLoaded) setIsSearching(true);

    try {
      const [sortField, sortDir] = sortValue.split(':');
      const response = await seniorsAPI.getAll({
        search: debouncedSearch || undefined,
        barangay: filterBarangay === 'All Barangays' ? undefined : filterBarangay,
        min_age: debouncedAgeMin || undefined,
        max_age: debouncedAgeMax || undefined,
        category: filterCategory === 'All Categories' ? undefined : filterCategory,
        sort: sortField,
        order: sortDir,
        page: page,
        per_page: itemsPerPage,
        fresh: fresh || undefined,
        signal: controller.signal as any,
      });
      
      if (response && response.data) {
        // Laravel Paginate returns data in 'data' field
        const meta = response.meta ?? response;
        setSeniors(response.data);
        setTotalPages(meta.last_page || 1);
        setTotalCount(meta.total || 0);
      } else {
        setSeniors(Array.isArray(response) ? response : []);
        setTotalPages(1);
        setTotalCount(Array.isArray(response) ? response.length : 0);
      }
      if (isInitial) setHasInitialLoaded(true);
    } catch (error: any) {
      if (error?.name === 'CanceledError' || error?.name === 'AbortError' || error?.code === 'ERR_CANCELED') {
        return;
      }
      if (!background) {
        notify('Failed to load member records from the server.', 'error');
      }
      if (isInitial) setHasInitialLoaded(true);
    } finally {
      if (isInitial) setLoading(false);
      else if (!background) setIsSearching(false);
    }
  };

  useEffect(() => {
    fetchSeniors();
  }, [debouncedSearch, debouncedAgeMin, debouncedAgeMax, filterBarangay, filterCategory, sortValue, page]);

  useEffect(() => {
    if (!filtersOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) setFiltersOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFiltersOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [filtersOpen]);

  useEffect(() => {
    scrollMainToTop();
  }, [page]);

  // Cleanup abort on unmount
  useEffect(() => {
    return () => { if (abortRef.current) abortRef.current.abort(); };
  }, []);

  // Listen for header search navigation events
  useEffect(() => {
    const handleBarangaySearch = (e: Event) => {
      const barangay = (e as CustomEvent).detail;
      if (barangay) {
        setFilterBarangay(barangay);
        setSearchTerm('');
        setDebouncedSearch('');
        setPage(1);
      }
    };

    const handleSeniorSearch = (e: Event) => {
      const senior = (e as CustomEvent).detail;
      if (senior) {
        // Set search to the person's name so they appear in the list, then open their detail view
        const name = `${senior.first_name || senior.firstName || ''} ${senior.last_name || senior.lastName || ''}`.trim();
        setSearchTerm(name);
        setDebouncedSearch(name);
        setPage(1);
        // Open their detail view after a brief delay for data to load
        setTimeout(() => {
          handleViewDetails(senior);
        }, 300);
      }
    };

    window.addEventListener('header-search-barangay', handleBarangaySearch);
    window.addEventListener('header-search-senior', handleSeniorSearch);
    return () => {
      window.removeEventListener('header-search-barangay', handleBarangaySearch);
      window.removeEventListener('header-search-senior', handleSeniorSearch);
    };
  }, []);

  const [idModalOpen, setIdModalOpen] = useState(false);
  const [viewModalOpen, setViewModalOpen] = useState(false);
  const [selectedSeniorForView, setSelectedSeniorForView] = useState<any>(null);
  const [fetchingDetails, setFetchingDetails] = useState(false);
  const [viewingDocId, setViewingDocId] = useState<number | null>(null);
  const [idGenerationSenior, setIdGenerationSenior] = useState<SeniorCitizen | null>(null);

  // Helper functions
  const handleViewDocument = async (seniorId: string, docId: number, docType: string) => {
    setViewingDocId(docId);
    try {
      const blob = await seniorsAPI.viewDocument(seniorId, docId);
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank');
      // Revoke after some time to free memory
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (error) {
      notify("Failed to open document. Please try again.", "error");
    } finally {
      setViewingDocId(null);
    }
  };

  const closeViewModal = () => {
    setViewModalOpen(false);
    onMemberModalChange?.(null);
  };

  const openMemberById = async (memberId: string, syncUrl = true) => {
    setFetchingDetails(true);
    setViewModalOpen(true);
    setSelectedSeniorForView(null);
    if (syncUrl) {
      onMemberModalChange?.(String(memberId));
    }
    try {
      const data = await seniorsAPI.getById(memberId as any);
      setSelectedSeniorForView(data);
    } catch (error) {
      notify("Failed to load member details.", "error");
      setViewModalOpen(false);
      onMemberModalChange?.(null);
    } finally {
      setFetchingDetails(false);
    }
  };

  const handleViewDetails = async (senior: SeniorCitizen) => {
    await openMemberById(String(senior.id), true);
  };

  // Auto-open member modal when navigated directly via #/registry/member/<id>
  const lastOpenedHashMemberRef = useRef<string | null>(null);
  useEffect(() => {
    if (!initialMemberId) {
      lastOpenedHashMemberRef.current = null;
      return;
    }
    if (lastOpenedHashMemberRef.current === initialMemberId) return;
    lastOpenedHashMemberRef.current = initialMemberId;
    openMemberById(initialMemberId, false);
  }, [initialMemberId]);

  const resolveEditExtension = (member: any) => {
    const middleName = member.middleName || member.middle_name || '';
    const extensionName =
      normalizeExtensionName(member.extensionName || member.extension_name) ||
      inferExtensionName(middleName, member.lastName || member.last_name, member.name);

    return {
      middleName: extensionName === 'Jr.' ? stripEmbeddedExtensionSuffix(middleName) : middleName,
      extensionName,
    };
  };

  const openEditMember = async (senior: SeniorCitizen) => {
    setIsProcessing(true);
    try {
      const fullData = await seniorsAPI.getById(senior.id as any);
      const merged = { ...senior, ...fullData } as any;
      const identity = resolveEditExtension(merged);
      setSelectedSenior(merged);
      setEditFormData({
        oscaId: getMemberOscaId(merged),
        firstName: merged.firstName || merged.first_name || '',
        middleName: identity.middleName,
        lastName: merged.lastName || merged.last_name || '',
        extensionName: identity.extensionName,
        dateOfBirth: merged.dateOfBirth || merged.date_of_birth || '',
        pensionStatus: merged.pensionStatus || merged.pension_status || '',
        barangay: merged.barangay || '',
        streetAddress: merged.streetAddress || merged.street_address || '',
        contactNumber: merged.contactNumber || merged.contact_number || '',
      });
    } catch (error: any) {
      // Fallback to current row data if detail fetch fails.
      const identity = resolveEditExtension(senior);
      setSelectedSenior(senior);
      setEditFormData({
        oscaId: getMemberOscaId(senior),
        firstName: senior.firstName || '',
        middleName: identity.middleName,
        lastName: senior.lastName || '',
        extensionName: identity.extensionName,
        dateOfBirth: senior.dateOfBirth || '',
        pensionStatus: senior.pensionStatus || '',
        barangay: senior.barangay || '',
        streetAddress: senior.streetAddress || '',
        contactNumber: senior.contactNumber || '',
      });
      notify('Loaded limited details. Some fields may need manual update.', 'warning');
    } finally {
      setIsProcessing(false);
    }
  };

  const calculateAge = (dob: string): number => {
    const today = new Date();
    const birth = new Date(dob);
    let age = today.getFullYear() - birth.getFullYear();
    const m = today.getMonth() - birth.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
    return age;
  };

  const mapPensionStatus = (status: string): string => {
    const map: Record<string, string> = {
      'indigent': 'Indigent',
      'pensioner': 'Pensioner',
      'national_social_pensioner': 'Social Pensioner',
      'local_social_pensioner': 'Social Pensioner',
    };
    return map[status] || 'None';
  };
  const [idPhoto, setIdPhoto] = useState<string | null>(null);
  const [isWebcamActive, setIsWebcamActive] = useState(false);
  const [isPhotoProcessing, setIsPhotoProcessing] = useState(false);
  const [cameraZoom, setCameraZoom] = useState(DEFAULT_CAMERA_ZOOM);
  const [isIdFlipped, setIsIdFlipped] = useState(false);
  const [mobileStep, setMobileStep] = useState<'photo' | 'preview'>('photo');
  const [useWhiteBackground, setUseWhiteBackground] = useState(true);
  const useWhiteBackgroundRef = useRef(true);

  const toggleWhiteBackground = () => {
    setUseWhiteBackground(prev => {
      const next = !prev;
      useWhiteBackgroundRef.current = next;
      return next;
    });
  };

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const liveCanvasRef = useRef<HTMLCanvasElement>(null);
  const cameraRequestRef = useRef(0);
  const segmentationLoopRef = useRef<number | null>(null);
  const rawPreviewLoopRef = useRef<number | null>(null);
  const liveMaskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const photoMaskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const temporalMaskRef = useRef<Uint8ClampedArray | null>(null);

  const buildRefinedMaskCanvas = (
    segmentationMask: CanvasImageSource,
    width: number,
    height: number,
    useTemporalSmoothing: boolean,
    canvasRef: React.MutableRefObject<HTMLCanvasElement | null>
  ): HTMLCanvasElement | null => {
    if (!canvasRef.current) {
      canvasRef.current = document.createElement('canvas');
    }

    const canvas = canvasRef.current;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      return null;
    }

    ctx.clearRect(0, 0, width, height);
    ctx.filter = MASK_BLUR_PX > 0 ? `blur(${MASK_BLUR_PX}px)` : 'none';
    ctx.drawImage(segmentationMask, 0, 0, width, height);
    ctx.filter = 'none';

    const maskImageData = ctx.getImageData(0, 0, width, height);
    const alphaMask = new Uint8ClampedArray(width * height);

    for (let i = 0, px = 0; i < maskImageData.data.length; i += 4, px++) {
      const confidence = maskImageData.data[i] / 255;
      const softened = smoothstep(MASK_MIN_CONFIDENCE, MASK_MAX_CONFIDENCE, confidence);
      alphaMask[px] = Math.round(softened * 255);
    }

    const erodedAlpha = erodeAlphaMask(alphaMask, width, height, MASK_EROSION_RADIUS);

    if (useTemporalSmoothing && temporalMaskRef.current && temporalMaskRef.current.length === erodedAlpha.length) {
      for (let i = 0; i < erodedAlpha.length; i++) {
        erodedAlpha[i] = Math.round(
          erodedAlpha[i] * TEMPORAL_MASK_BLEND + temporalMaskRef.current[i] * (1 - TEMPORAL_MASK_BLEND)
        );
      }
    }

    temporalMaskRef.current = new Uint8ClampedArray(erodedAlpha);

    for (let i = 0, px = 0; i < maskImageData.data.length; i += 4, px++) {
      maskImageData.data[i] = 255;
      maskImageData.data[i + 1] = 255;
      maskImageData.data[i + 2] = 255;
      maskImageData.data[i + 3] = erodedAlpha[px];
    }

    ctx.putImageData(maskImageData, 0, 0);
    return canvas;
  };

  // Draggable Text Configuration
  const [textConfig, setTextConfig] = useState(initialTextPositions);
  const [selectedField, setSelectedField] = useState<string | null>(null);

  const updateTextConfig = (id: string, newConfig: any) => {
    setTextConfig(prev => ({ ...prev, [id]: newConfig }));
  };

  // Confirmation state
  const [confirmState, setConfirmState] = useState<{
    isOpen: boolean;
    type: 'Delete' | 'Decease' | null;
    senior: SeniorCitizen | null;
  }>({ isOpen: false, type: null, senior: null });

  const itemsPerPage = 15;
  const isAdmin = currentUser.role === 'Admin';
  const isStaff = currentUser.role === 'Staff';
  const canGenerateID = isAdmin || isStaff;

  // Debounce search term: 260ms balances instant feel vs fewer requests, abort keeps last keystroke fast
  // Only activate fast search after initial skeleton has loaded
  useEffect(() => {
    if (!hasInitialLoaded) return;
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm.trim());
      setDebouncedAgeMin(ageMin.trim());
      setDebouncedAgeMax(ageMax.trim());
      setPage(1);
    }, 260);

    return () => clearTimeout(timer);
  }, [searchTerm, ageMin, ageMax, hasInitialLoaded]);

  // No need for client-side filtering and pagination as we use server-side
  const displayedSeniors = seniors;

  const handleAction = async () => {
    const { type, senior } = confirmState;
    if (!senior || !type) return;

    const prevSeniors = seniors;
    const prevTotalCount = totalCount;
    const prevTotalPages = totalPages;
    const prevPage = page;

    // Optimistic UI: apply status/deletion immediately and roll back on failure.
    setConfirmState({ isOpen: false, type: null, senior: null });
    if (type === 'Delete') {
      setSeniors((prev) => prev.filter((s) => s.id !== senior.id));
      const nextTotalCount = Math.max(0, totalCount - 1);
      const nextTotalPages = Math.max(1, Math.ceil(nextTotalCount / itemsPerPage));
      setTotalCount(nextTotalCount);
      setTotalPages(nextTotalPages);
      if (page > nextTotalPages) setPage(nextTotalPages);
    } else if (type === 'Decease') {
      setSeniors((prev) =>
        prev.map((s) =>
          s.id === senior.id
            ? { ...s, status: 'Deceased', oscaId: undefined, formerOscaId: (senior as any).oscaId || senior.id }
            : s
        )
      );
    }

    setIsProcessing(true);
    try {
      const recordId = (senior as any).recordId ?? senior.id;
      if (type === 'Delete') {
        await seniorsAPI.delete(recordId as any);
        notify(`Record for ${senior.name} has been deleted. Its OSCA ID is now available for reuse.`, 'error');
      } else if (type === 'Decease') {
        await seniorsAPI.markDeceased(recordId as any, new Date().toISOString().split('T')[0]);
        notify(`Status for ${senior.name} marked as Deceased. Its OSCA ID is now available for reuse.`, 'warning');
      }
    } catch (error: any) {
      console.error(error);
      setSeniors(prevSeniors);
      setTotalCount(prevTotalCount);
      setTotalPages(prevTotalPages);
      setPage(prevPage);
      notify(`Failed to perform ${type.toLowerCase()} action.`, 'error');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleGenerateID = (senior: SeniorCitizen) => {
    setIdGenerationSenior(senior);
    setIdPhoto(senior.idPhoto || null);
    setTextConfig(INITIAL_ID_CONFIG);
    setIsWebcamActive(false);
    setIsIdFlipped(false);
    setMobileStep('photo'); // Reset to photo step on mobile
    setIdModalOpen(true);
    // Preload the model to reduce delay on first capture/upload.
    void getSelfieSegmentationInstance().catch(() => undefined);

    // Fetch fresh details in background to ensure latest extensionName, photo, etc.
    const targetId = senior.id || (senior as any).oscaId || (senior as any).osca_id;
    if (targetId) {
      seniorsAPI.getByIdFresh(targetId)
        .then((fullData: any) => {
          if (fullData) {
            setIdGenerationSenior((prev: any) => {
              if (!prev || (prev.id !== senior.id && prev.oscaId !== senior.oscaId)) return prev;
              return { ...prev, ...fullData };
            });
            if (fullData.idPhoto) {
              setIdPhoto((curr) => curr || fullData.idPhoto);
            }
          }
        })
        .catch(() => undefined);
    }
  };

  const startWebcam = async () => {
    const cameraRequestId = ++cameraRequestRef.current;
    setIsWebcamActive(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user', // Use front camera if available
          width: { ideal: 1080 },
          height: { ideal: 720 },
        }
      });

      if (cameraRequestId !== cameraRequestRef.current) {
        stream.getTracks().forEach(track => track.stop());
        setIsWebcamActive(false);
        return;
      }

      setCameraZoom(DEFAULT_CAMERA_ZOOM);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        const selfieSegmentationPromise = getSelfieSegmentationInstance();
        let segmentationReady = false;

        const drawRawPreview = () => {
          const video = videoRef.current;
          const canvas = liveCanvasRef.current;
          if (!video || !canvas || video.paused || video.ended) return;

          if (!segmentationReady) {
            const width = video.videoWidth || 640;
            const height = video.videoHeight || 480;
            if (canvas.width !== width || canvas.height !== height) {
              canvas.width = width;
              canvas.height = height;
            }
            const context = canvas.getContext('2d');
            if (context) {
              context.imageSmoothingEnabled = true;
              context.imageSmoothingQuality = 'high';
              context.filter = PHOTO_ENHANCEMENT_FILTER;
              context.drawImage(video, 0, 0, canvas.width, canvas.height);
              context.filter = 'none';
            }
          }

          rawPreviewLoopRef.current = requestAnimationFrame(drawRawPreview);
        };

        const setupSegmentation = async () => {
          const selfieSegmentation = await selfieSegmentationPromise;
          if (cameraRequestId !== cameraRequestRef.current) return;

        selfieSegmentation.onResults((results: any) => {
          if (!liveCanvasRef.current) return;
          const canvas = liveCanvasRef.current;
          const ctx = canvas.getContext('2d');
          if (!ctx) return;
          
          canvas.width = results.image.width;
          canvas.height = results.image.height;
          
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          
          if (useWhiteBackgroundRef.current) {
            // 1. Draw the raw captured image with filters applied
            ctx.filter = PHOTO_ENHANCEMENT_FILTER;
            ctx.drawImage(results.image, 0, 0, canvas.width, canvas.height);
            
            // 2. Use a soft alpha matte so hair/clothing edges blend naturally.
            ctx.filter = 'none';
            ctx.globalCompositeOperation = 'destination-in';
            const refinedMask = buildRefinedMaskCanvas(
              results.segmentationMask,
              canvas.width,
              canvas.height,
              true,
              liveMaskCanvasRef
            );
            if (refinedMask) {
              ctx.drawImage(refinedMask, 0, 0, canvas.width, canvas.height);
            } else {
              ctx.drawImage(results.segmentationMask, 0, 0, canvas.width, canvas.height);
            }
            
            // 3. Draw a solid white background behind the now-transparent background
            ctx.globalCompositeOperation = 'destination-over';
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            
            // Reset
            ctx.globalCompositeOperation = 'source-over';
          } else {
            // Just draw the raw webcam feed with enhancement
            ctx.filter = PHOTO_ENHANCEMENT_FILTER;
            ctx.drawImage(results.image, 0, 0, canvas.width, canvas.height);
            ctx.filter = 'none';
          }
        });

        segmentationReady = true;
        if (rawPreviewLoopRef.current) {
          cancelAnimationFrame(rawPreviewLoopRef.current);
          rawPreviewLoopRef.current = null;
        }

        // Use requestAnimationFrame for processing video frames
        let lastTime = -1;
        const processStream = async () => {
          if (!videoRef.current || videoRef.current.paused || videoRef.current.ended) return;
          
          // Only process if the video has a new frame
          if (videoRef.current.currentTime !== lastTime) {
            lastTime = videoRef.current.currentTime;
            try {
              await selfieSegmentation.send({ image: videoRef.current });
            } catch (e) {
              console.error('Frame processing error', e);
            }
          }
          segmentationLoopRef.current = requestAnimationFrame(processStream);
        };
        
        processStream();
        };

        videoRef.current.onloadeddata = () => {
          drawRawPreview();
          setupSegmentation().catch(() => {
            notify('Camera is ready. Background cleanup is unavailable right now.', 'warning');
          });
        };
      }
    } catch (err) {
      notify("Error accessing camera. Please check permissions.", "error");
      setIsWebcamActive(false);
    }
  };

  const capturePhoto = async () => {
    if (liveCanvasRef.current && canvasRef.current && videoRef.current) {
      const liveCanvas = liveCanvasRef.current;
      const canvas = canvasRef.current;
      const context = canvas.getContext('2d');
      if (context) {
        // Exact 1:1 output with center crop and zoom support.
        const zoom = Math.max(1, Number(cameraZoom) || 1);
        const sourceSize = Math.min(liveCanvas.width, liveCanvas.height) / zoom;
        const startX = (liveCanvas.width - sourceSize) / 2;
        const startY = (liveCanvas.height - sourceSize) / 2;

        context.drawImage(liveCanvas, startX, startY, sourceSize, sourceSize, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/png');
        stopWebcam();
        setMobileStep('preview');

        setIdPhoto(dataUrl);
        notify("Photo captured successfully.", "success");
      }
    }
  };

  const loadImage = (source: string): Promise<HTMLImageElement> => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.src = source;
    });
  };

  const flattenImageOnWhite = (source: string): Promise<string> => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || img.width;
        canvas.height = img.naturalHeight || img.height;

        const context = canvas.getContext('2d');
        if (!context) {
          reject(new Error('Unable to process image.'));
          return;
        }

        context.fillStyle = '#FFFFFF';
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(img, 0, 0);
        resolve(canvas.toDataURL('image/png'));
      };
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.src = source;
    });
  };

  const resizeImageForProcessing = (source: string, maxDimension: number): Promise<string> => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const width = img.naturalWidth || img.width;
        const height = img.naturalHeight || img.height;
        const scale = Math.min(1, maxDimension / Math.max(width, height));

        if (scale === 1) {
          resolve(source);
          return;
        }

        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(width * scale));
        canvas.height = Math.max(1, Math.round(height * scale));

        const context = canvas.getContext('2d');
        if (!context) {
          reject(new Error('Unable to resize image.'));
          return;
        }

        context.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/png'));
      };
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.src = source;
    });
  };

  const compositeWithWhiteUsingMask = async (originalSource: string): Promise<string> => {
    const originalImg = await loadImage(originalSource);
    const selfieSegmentation = await getSelfieSegmentationInstance();
    
    return new Promise<string>((resolve, reject) => {
      selfieSegmentation.onResults((results) => {
        try {
          const width = results.image.width;
          const height = results.image.height;
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) throw new Error('Unable to render context');

          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';

          // 1. Draw raw image with filter
          ctx.filter = PHOTO_ENHANCEMENT_FILTER;
          ctx.drawImage(results.image, 0, 0, width, height);

          // 2. Use destination-in with a refined soft mask to improve edges.
          ctx.filter = 'none';
          ctx.globalCompositeOperation = 'destination-in';
          const refinedMask = buildRefinedMaskCanvas(
            results.segmentationMask,
            width,
            height,
            false,
            photoMaskCanvasRef
          );
          if (refinedMask) {
            ctx.drawImage(refinedMask, 0, 0, width, height);
          } else {
            ctx.drawImage(results.segmentationMask, 0, 0, width, height);
          }

          // 3. Draw white background behind
          ctx.globalCompositeOperation = 'destination-over';
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, width, height);

          // Reset
          ctx.globalCompositeOperation = 'source-over';
          resolve(canvas.toDataURL('image/png'));
        } catch (error) {
          reject(error);
        }
      });

      selfieSegmentation.send({ image: originalImg }).catch(reject);
    });
  };

  const processPhotoWithWhiteBackground = async (source: string): Promise<string> => {
    try {
      const optimizedSource = await resizeImageForProcessing(source, PHOTO_PROCESS_MAX_DIMENSION);
      return await compositeWithWhiteUsingMask(optimizedSource);
    } catch (error) {
      return flattenImageOnWhite(source);
    }
  };

  const stopWebcam = () => {
    cameraRequestRef.current += 1;
    if (segmentationLoopRef.current) {
      cancelAnimationFrame(segmentationLoopRef.current);
      segmentationLoopRef.current = null;
    }
    if (rawPreviewLoopRef.current) {
      cancelAnimationFrame(rawPreviewLoopRef.current);
      rawPreviewLoopRef.current = null;
    }
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach(track => track.stop());
      videoRef.current.srcObject = null;
    }
    setIsWebcamActive(false);
    setCameraZoom(DEFAULT_CAMERA_ZOOM);
    temporalMaskRef.current = null;
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const reader = new FileReader();
      reader.onloadend = async () => {
        setIsPhotoProcessing(true);
        try {
          let processedImage;
          if (useWhiteBackgroundRef.current) {
             processedImage = await processPhotoWithWhiteBackground(reader.result as string);
          } else {
             processedImage = reader.result as string;
          }
          setIdPhoto(processedImage);
          setMobileStep('preview'); // Move to preview on mobile
          notify("Image uploaded successfully. Click 'Save' to update profile.", "success");
        } catch (error) {
          notify("Failed to process uploaded image.", "error");
        } finally {
          setIsPhotoProcessing(false);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const savePhoto = async () => {
    if (!idPhoto || !idGenerationSenior) return;
    try {
      setLoading(true);
      await seniorsAPI.updatePhoto(idGenerationSenior.id, idPhoto);
      notify("Profile photo updated successfully in registry.", "success");
      // Update local state for the senior list
      setSeniors(prev => prev.map(s => s.id === idGenerationSenior.id ? { ...s, idPhoto: idPhoto } : s));
    } catch (error: any) {
      console.error(error); notify("Failed to save photo.", "error");
    } finally {
      setLoading(false);
    }
  };

  const [photoConfirmOpen, setPhotoConfirmOpen] = useState(false);
  const [isDeletingPhoto, setIsDeletingPhoto] = useState(false);

  const confirmDeletePhoto = async () => {
    if (!idGenerationSenior) return;
    try {
      setIsDeletingPhoto(true);
      await seniorsAPI.deletePhoto(idGenerationSenior.id);
      const targetOscaId = getMemberOscaId(idGenerationSenior);
      setIdPhoto(null);
      setSeniors(prev => prev.map(s => (getMemberOscaId(s) === targetOscaId ? { ...s, idPhoto: null } : s)));
      setSelectedSeniorForView(prev =>
        prev && getMemberOscaId(prev) === targetOscaId ? { ...prev, idPhoto: null } : prev
      );
      notify("Profile photo removed.", "success");
      setPhotoConfirmOpen(false);
    } catch (error: any) {
      console.error(error); notify("Failed to remove photo.", "error");
    } finally {
      setIsDeletingPhoto(false);
    }
  };

  const closeIdModal = () => {
    if (isPhotoProcessing) return;
    stopWebcam();
    setIdModalOpen(false);
    setIdGenerationSenior(null);
  };

  const handlePrint = async () => {
      notify("Opening print preview...", "info");

      // Log the printing action
      if (idGenerationSenior) {
        try {
          await activityLogsAPI.log({
            action: 'PRINTED_ID',
            target_type: 'Senior',
            target_id: idGenerationSenior.id,
            details: {
              osca_id: idGenerationSenior.id,
              name: formatIdDisplayName(idGenerationSenior)
            }
          });
        } catch (err) {
          // Silent fail on log action
        }
      }

      // Set document title to senior's name for the print dialog / "Save as PDF"
      const originalTitle = document.title;
      if (idGenerationSenior) {
        document.title = formatIdDisplayName(idGenerationSenior);
      }

      const restoreTitle = () => {
        document.title = originalTitle;
        window.removeEventListener('afterprint', restoreTitle);
      };
      window.addEventListener('afterprint', restoreTitle);

      setTimeout(() => {
        window.print();
      }, 500);
  };

  const rowActionsRef = useRef({
    onView: handleViewDetails,
    onEdit: openEditMember,
    onGenerateId: handleGenerateID,
    onDecease: (senior: SeniorCitizen) => setConfirmState({ isOpen: true, type: 'Decease', senior }),
    onDelete: (senior: SeniorCitizen) => setConfirmState({ isOpen: true, type: 'Delete', senior }),
  });
  rowActionsRef.current.onView = handleViewDetails;
  rowActionsRef.current.onEdit = openEditMember;
  rowActionsRef.current.onGenerateId = handleGenerateID;

  const onRowView = useCallback((s: SeniorCitizen) => rowActionsRef.current.onView(s), []);
  const onRowEdit = useCallback((s: SeniorCitizen) => rowActionsRef.current.onEdit(s), []);
  const onRowGenerateId = useCallback((s: SeniorCitizen) => rowActionsRef.current.onGenerateId(s), []);
  const onRowDecease = useCallback((s: SeniorCitizen) => rowActionsRef.current.onDecease(s), []);
  const onRowDelete = useCallback((s: SeniorCitizen) => rowActionsRef.current.onDelete(s), []);

  const filtersActive =
    searchTerm !== '' ||
    filterBarangay !== 'All Barangays' ||
    filterCategory !== 'All Categories' ||
    ageMin !== '' ||
    ageMax !== '';

  const activeFilterCount =
    (filterBarangay !== 'All Barangays' ? 1 : 0) +
    (filterCategory !== 'All Categories' ? 1 : 0) +
    (ageMin !== '' ? 1 : 0) +
    (ageMax !== '' ? 1 : 0);

  const resetFilters = () => {
    setSearchTerm('');
    setFilterBarangay('All Barangays');
    setFilterCategory('All Categories');
    setAgeMin('');
    setAgeMax('');
    setPage(1);
  };

  const handleGenerateReport = async () => {
    if (isExporting) return;

    const [sortField, sortDir] = sortValue.split(':');
    const params = {
      barangay: filterBarangay === 'All Barangays' ? undefined : filterBarangay,
      category: filterCategory === 'All Categories' ? undefined : filterCategory,
      min_age: debouncedAgeMin || ageMin.trim() || undefined,
      max_age: debouncedAgeMax || ageMax.trim() || undefined,
      search: debouncedSearch || searchTerm.trim() || undefined,
      status: 'Active',
      sort: sortField,
      order: sortDir,
      filtered: true,
    };

    if (backgroundTasks) {
      setIsExporting(true);
      try {
        await backgroundTasks.startReportExport(params, filterBarangay);
      } catch {
        // Error notification already shown by BackgroundTasksContext
      } finally {
        setIsExporting(false);
      }
      return;
    }

    setIsExporting(true);
    notify('Preparing your Excel report. Please wait...', 'info');

    try {
      const { blob, filename } = await reportsAPI.downloadSeniorCitizensReport(params);

      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);

      notify(`Excel report (${filename}) has been downloaded.`, 'success');
    } catch (error) {
      console.error('Failed to export report:', error);
      notify('Failed to generate report. Please try again.', 'error');
    } finally {
      setIsExporting(false);
    }
  };
  
  return (
    <div className="space-y-8">
      {/* Controls Bar */}
      <div className="relative z-30 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 w-full">
          {/* Search Input */}
          <div className="relative group flex-1 lg:w-[320px]">
            <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-systemBlue transition-colors pointer-events-none">
              <Search size={16} strokeWidth={2.5} />
            </div>
            <input 
              id="registry-search"
              name="registrySearch"
              type="text" 
              placeholder={hasInitialLoaded ? "Search name, ID, or barangay..." : "Loading records..."}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              disabled={!hasInitialLoaded && loading}
              className="w-full pl-10 pr-10 py-2.5 bg-white border border-slate-200 rounded-xl text-[13px] text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-systemBlue/50 focus:ring-3 focus:ring-systemBlue/10 transition-[border-color,background-color,box-shadow] duration-150 font-medium shadow-sm disabled:bg-slate-50 disabled:text-slate-400 disabled:cursor-wait"
            />
            {isSearching && hasInitialLoaded && (
              <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-systemBlue">
                <Loader2 size={14} className="animate-spin" />
              </span>
            )}
            {!isSearching && searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                aria-label="Clear search"
                className="search-clear-in absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-full transition-colors"
              >
                <X size={14} strokeWidth={2.5} />
              </button>
            )}
            {!hasInitialLoaded && loading && (
              <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                <Loader2 size={14} className="animate-spin" />
              </span>
            )}
          </div>

          {/* Sort Select */}
          <div className="relative w-full sm:w-[190px] shrink-0">
            <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">
              <ArrowUpDown size={16} />
            </div>
            <select
              id="registry-sort"
              name="registrySort"
              value={sortValue}
              onChange={(e) => { setSortValue(e.target.value); setPage(1); }}
              className="w-full pl-10 pr-8 py-2.5 bg-white border border-slate-200 rounded-xl text-[13px] text-slate-800 focus:outline-none focus:border-systemBlue/50 focus:ring-3 focus:ring-systemBlue/10 transition-[border-color,background-color,box-shadow] duration-150 font-semibold shadow-sm cursor-pointer appearance-none"
            >
              <option value="created_at:desc">Newest first</option>
              <option value="created_at:asc">Oldest first</option>
              <option value="last_name:asc">Name A–Z</option>
              <option value="last_name:desc">Name Z–A</option>
              <option value="age:asc">Age: youngest first</option>
              <option value="age:desc">Age: oldest first</option>
            </select>
            <div className="absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
              <ChevronRight size={14} className="rotate-90" />
            </div>
          </div>

          {/* Filters Dropdown */}
          <div className="relative shrink-0" ref={dropdownRef}>
            <button
              type="button"
              aria-expanded={filtersOpen}
              onClick={() => setFiltersOpen((o) => !o)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl border text-[13px] font-semibold shadow-sm transition-colors ${filtersOpen || activeFilterCount > 0 ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'}`}
            >
              <Filter size={16} strokeWidth={2.5} />
              Filters
              {activeFilterCount > 0 && (
                <span className="min-w-5 h-5 px-1 grid place-items-center rounded-full bg-systemBlue text-white text-[10px] font-extrabold tabular-nums">{activeFilterCount}</span>
              )}
            </button>

            <Popover
              open={filtersOpen}
              origin="top right"
              className="absolute right-0 top-full mt-2 w-[min(300px,calc(100vw-2rem))] bg-white border border-slate-200 rounded-2xl shadow-xl shadow-slate-200/60 p-4 space-y-4 z-50"
            >
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2">Barangay</p>
                  <div className="relative">
                    <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">
                      <MapPin size={16} />
                    </div>
                    <select
                      id="registry-barangay-filter"
                      name="registryBarangayFilter"
                      value={filterBarangay}
                      onChange={(e) => { setFilterBarangay(e.target.value); setPage(1); }}
                      className="w-full pl-10 pr-8 py-2.5 bg-white border border-slate-200 rounded-xl text-[13px] text-slate-800 focus:outline-none focus:border-systemBlue/50 focus:ring-3 focus:ring-systemBlue/10 transition-[border-color,box-shadow] duration-200 font-semibold shadow-sm cursor-pointer appearance-none"
                    >
                      <option value="All Barangays">All Barangays</option>
                      {barangays.map(b => (
                        <option key={b} value={b}>{b}</option>
                      ))}
                    </select>
                    <div className="absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                      <ChevronRight size={14} className="rotate-90" />
                    </div>
                  </div>
                </div>

                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2">Category</p>
                  <div className="relative">
                    <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">
                      <Users size={16} />
                    </div>
                    <select
                      id="registry-category-filter"
                      name="registryCategoryFilter"
                      value={filterCategory}
                      onChange={(e) => { setFilterCategory(e.target.value); setPage(1); }}
                      className="w-full pl-10 pr-8 py-2.5 bg-white border border-slate-200 rounded-xl text-[13px] text-slate-800 focus:outline-none focus:border-systemBlue/50 focus:ring-3 focus:ring-systemBlue/10 transition-[border-color,box-shadow] duration-200 font-semibold shadow-sm cursor-pointer appearance-none"
                    >
                      <option value="All Categories">All Categories</option>
                      <option value="National">National</option>
                      <option value="Local">Local</option>
                      <option value="Pensioner">Pensioner</option>
                      <option value="Indigent">Indigent</option>
                      <option value="None">None</option>
                    </select>
                    <div className="absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                      <ChevronRight size={14} className="rotate-90" />
                    </div>
                  </div>
                </div>

                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2">Age range</p>
                  <div className="flex items-center gap-2">
                    <input
                      id="registry-age-min"
                      name="registryAgeMin"
                      type="text"
                      inputMode="numeric"
                      placeholder="Min age"
                      value={ageMin}
                      onChange={(e) => setAgeMin(e.target.value.replace(/[^0-9]/g, '').slice(0, 3))}
                      disabled={!hasInitialLoaded && loading}
                      className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-[13px] text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-systemBlue/50 focus:ring-3 focus:ring-systemBlue/10 transition-[border-color,box-shadow] duration-200 font-semibold shadow-sm tabular-nums disabled:bg-slate-50 disabled:text-slate-400 disabled:cursor-wait"
                    />
                    <span className="text-slate-300 font-bold">–</span>
                    <input
                      id="registry-age-max"
                      name="registryAgeMax"
                      type="text"
                      inputMode="numeric"
                      placeholder="Max age"
                      value={ageMax}
                      onChange={(e) => setAgeMax(e.target.value.replace(/[^0-9]/g, '').slice(0, 3))}
                      disabled={!hasInitialLoaded && loading}
                      className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-[13px] text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-systemBlue/50 focus:ring-3 focus:ring-systemBlue/10 transition-[border-color,box-shadow] duration-200 font-semibold shadow-sm tabular-nums disabled:bg-slate-50 disabled:text-slate-400 disabled:cursor-wait"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                  {filtersActive ? (
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="flex items-center gap-1.5 text-[12px] font-bold text-slate-500 hover:text-rose-600 transition-colors"
                    >
                      <X size={14} strokeWidth={2.5} /> Reset all
                    </button>
                  ) : (
                    <span className="text-[12px] font-medium text-slate-400">No filters applied</span>
                  )}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setFiltersOpen(false);
                        handleGenerateReport();
                      }}
                      disabled={isExporting || totalCount === 0}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 text-white text-[12px] font-bold hover:bg-emerald-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
                      title="Export report based on current filters"
                    >
                      <FileSpreadsheet size={14} /> Export Report
                    </button>
                    <button
                      type="button"
                      onClick={() => setFiltersOpen(false)}
                      className="px-4 py-2 rounded-xl bg-slate-900 text-white text-[12px] font-bold hover:bg-slate-700 transition-colors"
                    >
                      Done
                    </button>
                  </div>
                </div>
            </Popover>
          </div>

          {/* Generate Report Button on Toolbar */}
          <button
            type="button"
            onClick={handleGenerateReport}
            disabled={isExporting || totalCount === 0}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-[13px] font-bold shadow-sm hover:bg-emerald-700 active:scale-[0.98] transition-[transform,background-color,box-shadow] duration-150 outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-1 shrink-0 ${
              isExporting || totalCount === 0 ? 'opacity-50 cursor-not-allowed shadow-none' : ''
            }`}
            title={filtersActive ? 'Generate report based on active filters' : 'Generate full active members report'}
          >
            {isExporting ? <Clock className="animate-spin" size={16} /> : <FileSpreadsheet size={16} />}
            <span className="hidden sm:inline">
              {isExporting ? 'GENERATING REPORT...' : 'GENERATE REPORT'}
            </span>
          </button>

          {/* Total */}
          <div className="flex items-center gap-2 px-4 py-2.5 bg-white border border-slate-200 rounded-xl shadow-sm whitespace-nowrap shrink-0">
            <Users size={16} className="text-slate-400" />
            <span className="text-[13px] font-extrabold text-slate-900 tabular-nums">{totalCount.toLocaleString()}</span>
            <span className="text-[11px] font-semibold text-slate-400">{totalCount === 1 ? 'member' : 'members'}</span>
          </div>
        </div>

        {/* Queue Alert banner */}
      {setView && (
        <div className="bg-gradient-to-r from-blue-50/50 to-indigo-50/20 border border-blue-100 rounded-2xl p-4 flex items-center gap-4 shadow-sm">
          <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-indigo-600 text-white rounded-xl flex items-center justify-center shrink-0 shadow-md shadow-blue-500/10">
            <FileCheck size={18} strokeWidth={2.5} />
          </div>
          <div className="flex-1 min-w-0">
            <h4 className="text-[10px] font-bold text-blue-900 uppercase tracking-widest mb-0.5">Queue Management</h4>
            <p className="text-[12px] font-semibold text-slate-600">
              Only validated members appear in this registry. Pending applicants or updates are stored in the{' '}
              <button
                onClick={() => setView(ViewType.APPROVAL)}
                className="text-systemBlue font-bold decoration-2 underline underline-offset-4 hover:text-blue-800 transition-colors focus:outline-none rounded-sm"
              >
                Approval Queue
              </button>
              .
            </p>
          </div>
        </div>
      )}
      
      {/* Table Container Card */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden relative">
        {isSearching && <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-orange-400 via-amber-400 to-blue-500 animate-pulse z-30" aria-hidden />}
        <TransitionWrapper
          isLoading={(loading && seniors.length === 0) || isSearching}
          animateContent={false}
          subtleRise
          skeleton={
            <RegistrySkeleton
              rows={isSearching ? Math.max(5, Math.min(15, seniors.length || 10)) : 15}
            />
          }
        >
        <div className="overflow-x-auto overflow-y-clip">
            <table className="w-full text-left table-fixed">
              <thead className="bg-slate-50/70">
                <tr className="border-b border-slate-100">
                  <TableHeadCell className="px-6 w-[32%]">Member Identity</TableHeadCell>
                  <TableHeadCell className="px-5 w-[14%]" align="center">Age / Locality</TableHeadCell>
                  <TableHeadCell className="px-5 w-[14%]" align="center">Category</TableHeadCell>
                  <TableHeadCell className="px-5 w-[12%]" align="center">Status</TableHeadCell>
                  <TableHeadCell className="px-5 w-[14%]" align="center">Modified</TableHeadCell>
                  <TableHeadCell className="px-6 w-[14%]" align="right">Actions</TableHeadCell>
                </tr>
              </thead>
              <tbody
                className="divide-y divide-slate-50 stagger-sequence"
              >
                {displayedSeniors.length > 0 ? displayedSeniors.map((senior) => (
                  <MemberTableRow
                    key={senior.id}
                    senior={senior}
                    canGenerateID={canGenerateID}
                    isAdmin={isAdmin}
                    onView={onRowView}
                    onEdit={onRowEdit}
                    onGenerateId={onRowGenerateId}
                    onDecease={onRowDecease}
                    onDelete={onRowDelete}
                  />
                )) : (
                  <EmptyTableRow
                    colSpan={6}
                    title="No Members Found"
                    message="Try adjusting your search criteria or barangay filter options."
                  />
                )}
              </tbody>
            </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-slate-100 bg-slate-50/30">
            <ShowingText
              from={displayedSeniors.length ? (page - 1) * itemsPerPage + 1 : 0}
              to={(page - 1) * itemsPerPage + displayedSeniors.length}
              total={totalCount}
              noun="members"
            />
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="w-8 h-8 rounded-lg border border-slate-200 bg-white text-slate-500 hover:border-systemBlue hover:text-systemBlue transition-colors duration-150 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center"
              >
                <ChevronLeft size={16} />
              </button>
              
              {/* Page Numbers */}
              {(() => {
                const windowStart = Math.max(1, Math.min(page - 2, Math.max(1, totalPages - 4)));
                const windowPages: number[] = [];
                for (let p = windowStart; p <= Math.min(totalPages, windowStart + 4); p++) windowPages.push(p);
                return windowPages.map((pageNum) => (
                  <button
                    key={pageNum}
                    onClick={() => setPage(pageNum)}
                    className={`w-8 h-8 rounded-lg text-[12px] font-bold transition-[background-color,border-color,color,box-shadow] duration-150 flex items-center justify-center ${
                      page === pageNum
                        ? 'bg-systemBlue text-white shadow-sm shadow-blue-500/20'
                        : 'border border-slate-200 bg-white text-slate-500 hover:border-systemBlue hover:text-systemBlue'
                    }`}
                  >
                    {pageNum}
                  </button>
                ));
              })()}

              <button
                type="button"
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="w-8 h-8 rounded-lg border border-slate-200 bg-white text-slate-500 hover:border-systemBlue hover:text-systemBlue transition-colors duration-150 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center"
              >
                <ChevronRight size={16} />
              </button>
              <PageJump page={page} totalPages={totalPages} onJump={setPage} />
            </div>
        </div>
        </TransitionWrapper>
      </div>

      {/* ID Generation Modal */}
      <ModalShell
        open={Boolean(idModalOpen && idGenerationSenior)}
        onClose={isPhotoProcessing ? undefined : closeIdModal}
        closeOnEscape={!isPhotoProcessing}
        ariaLabel="Generate Member ID"
        backdropClassName="id-print-overlay fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/50 overflow-y-auto"
        panelClassName="id-generation-modal bg-white rounded-[2rem] w-full max-w-6xl shadow-2xl shadow-slate-950/20 overflow-hidden flex flex-col max-h-[92vh] print:hidden"
        beforePanel={
          idGenerationSenior ? (
            <div className="id-print-sheet hidden print:flex flex-col items-center justify-start gap-0 p-0 bg-white w-full">
              <style>{`
                @media print {
                  ${ID_PRINT_PAGE_CSS}
                  body > * {
                    display: none !important;
                  }
                  body > #modal-root {
                    display: block !important;
                  }
                  body > .id-print-overlay {
                    display: block !important;
                  }
                  #modal-root > * {
                    display: none !important;
                  }
                  #modal-root > .id-print-overlay {
                    display: block !important;
                  }
                  .id-print-overlay {
                    position: static !important;
                    inset: auto !important;
                    z-index: auto !important;
                    width: auto !important;
                    height: auto !important;
                    min-height: 0 !important;
                    max-height: none !important;
                    margin: 0 !important;
                    padding: 0 !important;
                    overflow: visible !important;
                    background: #fff !important;
                    backdrop-filter: none !important;
                    -webkit-backdrop-filter: none !important;
                    animation: none !important;
                    opacity: 1 !important;
                  }
                  .id-generation-modal {
                    display: none !important;
                  }
                  .id-print-sheet {
                    display: block !important;
                    width: auto !important;
                    margin: 0 !important;
                    padding: 0 !important;
                    background: #fff !important;
                  }
                  ${ID_CARD_PRINT_CSS}
                }
              `}</style>

              <IdPrintPair
                front={
                  <>
                    {/* Background Image Tag for better print reliability */}
                    <img src="img/FRONT.jpg" className="absolute inset-0 w-full h-full object-cover z-0" alt="" />

                    <div className="absolute inset-0 z-10">
                      <div className="absolute [left:12px] [top:139px] [width:125px] [height:127px] overflow-hidden flex items-center justify-center">
                        {idPhoto && <ProfilePhoto src={idPhoto} name={formatIdDisplayName(idGenerationSenior)} />}
                      </div>

                      <div className="absolute inset-0 z-20">
                        <StaticLabel text={formatIdDisplayName(idGenerationSenior)} config={textConfig.name} className="font-black text-slate-900 uppercase" />
                        <StaticLabel text={`Brgy. ${idGenerationSenior.barangay}`} config={textConfig.barangay} className="font-black text-slate-900 uppercase" />
                        <StaticLabel text="Pagsanjan, Laguna" config={textConfig.city} className="font-black text-slate-900 uppercase" />
                        <StaticLabel text={String(idGenerationSenior.age)} config={textConfig.age} className="font-black text-slate-900" />
                        <StaticLabel
                          text={idGenerationSenior.dateOfBirth
                            ? new Date(idGenerationSenior.dateOfBirth).toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric' })
                            : 'N/A'}
                          config={textConfig.dob}
                          className="font-black text-slate-900"
                        />
                        <StaticLabel
                          text={(idGenerationSenior as any).sex || idGenerationSenior.gender}
                          config={textConfig.gender}
                          className="font-black text-slate-900 uppercase"
                        />
                        <StaticLabel text={new Date().toLocaleDateString('en-US', { month: 'numeric', day: 'numeric', year: 'numeric' })} config={textConfig.dateIssued} className="font-black text-slate-900" />
                        <StaticLabel text={idGenerationSenior.id} config={textConfig.id} className="font-black text-rose-600 tracking-tighter" />
                      </div>
                    </div>
                  </>
                }
              />
            </div>
          ) : null
        }
      >
        {idGenerationSenior && (
          <>
             <div className="p-5 md:px-7 md:py-5 border-b border-slate-100 flex items-center justify-between bg-white z-10">
               <div className="flex items-center gap-3">
                 <div className="p-2 bg-systemBlue text-white rounded-xl">
                   <IdCard size={24} />
                 </div>
                 <div>
                   <h3 className="text-lg font-black text-slate-900">Generate Member ID</h3>
                   <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Preview and Issue OSCA ID</p>
                 </div>
               </div>
               <button type="button" aria-label="Close ID generator" onClick={closeIdModal} disabled={isPhotoProcessing} className="p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 rounded-full transition-colors disabled:opacity-40 disabled:cursor-not-allowed"><X size={24} /></button>
             </div>

             <div className="id-modal-content flex flex-col lg:flex-row flex-1 overflow-hidden relative">
                <ModalShell
                  open={isPhotoProcessing}
                  closeOnEscape={false}
                  ariaLabel="Processing photo"
                  backdropClassName="fixed inset-0 z-[120] bg-slate-900/55 flex items-center justify-center p-6"
                  panelClassName="w-full max-w-sm bg-amber-50 dark:bg-surface-elevated rounded-3xl shadow-2xl border border-line px-6 py-7 text-center"
                >
                  <div className="mx-auto mb-4 w-16 h-16 rounded-2xl bg-white/70 border border-slate-200/80 flex items-center justify-center shadow-sm">
                    <img src="img/pjn_logo.png" alt="Pagsanjan Logo" width={40} height={40} decoding="async" className="w-10 h-10 object-contain" />
                  </div>

                  <div className="inline-flex items-center justify-center gap-2 px-3 py-1.5 rounded-full bg-blue-50 border border-blue-100 mb-3">
                    <Loader2 size={14} className="animate-spin text-blue-900" />
                    <span className="text-[10px] font-black uppercase tracking-[0.18em] text-blue-900">Processing</span>
                  </div>

                  <p className="text-lg font-black tracking-tight text-slate-900">Processing photo...</p>
                  <p className="text-sm font-medium text-slate-600 mt-1">Applying background cleanup and finalizing ID image.</p>
                </ModalShell>
                {/* Left Panel: Photo Capture */}
                <div className={`id-modal-photo-panel w-full lg:w-1/3 p-6 md:p-7 overflow-y-auto ${mobileStep === 'photo' ? 'block' : 'hidden lg:block'}`}>
                   <h4 className="text-sm font-black uppercase tracking-widest text-slate-500 mb-4">Member Photo</h4>
                   <div className="aspect-square bg-slate-200 rounded-2xl mb-4 overflow-hidden relative border-2 border-slate-300 flex items-center justify-center">
                      {isWebcamActive ? (
                        <>
                          <video
                            ref={videoRef}
                            autoPlay
                            playsInline
                            className="hidden"
                          />
                          <canvas
                            ref={liveCanvasRef}
                            className="id-camera-preview w-full h-full object-cover"
                            style={{ transform: `scale(${cameraZoom})` }}
                          />
                          {/* ID Photo Guide Overlay */}
                          <div className="absolute inset-0 pointer-events-none flex items-center justify-center opacity-60">
                             <svg viewBox="0 0 200 200" className="w-full h-full text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]" preserveAspectRatio="xMidYMid meet">
                               {/* Face Oval */}
                               <ellipse cx="100" cy="85" rx="38" ry="50" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="4,4" />
                               
                               {/* Ears */}
                               <path d="M 62 80 C 55 75, 55 95, 62 90" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="4,4" />
                               <path d="M 138 80 C 145 75, 145 95, 138 90" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="4,4" />

                               {/* Eyes Guide Line */}
                               <line x1="80" y1="80" x2="120" y2="80" stroke="currentColor" strokeWidth="0.5" strokeDasharray="2,2" opacity="0.7" />
                               
                               {/* Nose Guide */}
                               <path d="M 100 80 L 100 95" stroke="currentColor" strokeWidth="0.5" strokeDasharray="2,2" opacity="0.7" />
                               
                               {/* Mouth Guide */}
                               <path d="M 90 105 Q 100 110 110 105" fill="none" stroke="currentColor" strokeWidth="0.5" strokeDasharray="2,2" opacity="0.7" />

                               {/* Shoulders */}
                               <path d="M 20 200 Q 20 145 100 145 Q 180 145 180 200" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="4,4" />
                             </svg>
                          </div>
                            <div className="absolute bottom-2 right-2 bg-black/60 text-white text-[10px] font-black px-2 py-1 rounded-lg uppercase tracking-wider">
                              Auto {cameraZoom.toFixed(2)}x | 1:1
                            </div>
                          <canvas ref={canvasRef} className="hidden" width={400} height={400} />
                        </>
                      ) : idPhoto ? (
                        <ProfilePhoto
                          src={idPhoto}
                          name={idGenerationSenior ? formatIdDisplayName(idGenerationSenior) : 'Member'}
                          alt="Member"
                          fallback={<User size={64} className="text-slate-400" />}
                        />
                      ) : (
                        <User size={64} className="text-slate-400" />
                      )}
                   </div>
                   <div className="space-y-3">
                      {!isWebcamActive ? (
                         <>
                          <button onClick={startWebcam} disabled={isPhotoProcessing} className="w-full py-3 bg-systemBlue text-white rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-blue-800 transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed"><Camera size={18} /> Open Webcam</button>
                           <div className="relative">
                            <input id="member-id-upload" name="memberIdPhoto" type="file" accept="image/*" disabled={isPhotoProcessing} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed" onChange={handleFileUpload} />
                            <button disabled={isPhotoProcessing} className="w-full py-3 bg-white border border-slate-200 text-slate-600 rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-slate-100 transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed"><Upload size={18} /> Upload Image</button>
                           </div>
                         </>
                      ) : (
                         <div className="grid grid-cols-2 gap-3">
                           <button onClick={stopWebcam} disabled={isPhotoProcessing} className="py-3 bg-slate-200 text-slate-600 rounded-xl font-bold hover:bg-slate-300 transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed">Cancel</button>
                           <button onClick={capturePhoto} disabled={isPhotoProcessing} className="py-3 bg-emerald-600 text-white rounded-xl font-bold hover:bg-emerald-700 transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed">Capture</button>
                         </div>
                      )}

                      {isWebcamActive && (
                        <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-3">
                          <button 
                            onClick={toggleWhiteBackground}
                            className={`w-full py-2.5 rounded-lg text-xs font-black uppercase tracking-wider transition-colors ${
                              useWhiteBackground 
                                ? 'bg-blue-100 text-blue-800 border border-blue-200 hover:bg-blue-200' 
                                : 'bg-slate-100 text-slate-600 border border-slate-200 hover:bg-slate-200'
                            }`}
                          >
                            AI White Background: {useWhiteBackground ? 'ON' : 'OFF'}
                          </button>
                          
                          <div className="space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">Zoom</span>
                              <span className="text-xs font-black text-blue-900">{cameraZoom.toFixed(2)}x</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setCameraZoom(prev => Math.max(MIN_CAMERA_ZOOM, Number((prev - CAMERA_ZOOM_STEP).toFixed(2))))}
                              className="w-9 h-9 rounded-lg border border-slate-200 bg-slate-50 text-slate-700 font-black hover:bg-slate-100"
                              aria-label="Zoom out"
                            >
                              -
                            </button>
                            <input
                              type="range"
                              min={MIN_CAMERA_ZOOM}
                              max={MAX_CAMERA_ZOOM}
                              step={CAMERA_ZOOM_STEP}
                              value={cameraZoom}
                              onChange={(e) => setCameraZoom(Number(e.target.value))}
                              className="w-full accent-blue-900"
                            />
                            <button
                              type="button"
                              onClick={() => setCameraZoom(prev => Math.min(MAX_CAMERA_ZOOM, Number((prev + CAMERA_ZOOM_STEP).toFixed(2))))}
                              className="w-9 h-9 rounded-lg border border-slate-200 bg-slate-50 text-slate-700 font-black hover:bg-slate-100"
                              aria-label="Zoom in"
                            >
                              +
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => setCameraZoom(DEFAULT_CAMERA_ZOOM)}
                            className="w-full py-2 rounded-lg bg-blue-50 text-blue-700 text-xs font-black uppercase tracking-wider hover:bg-blue-100"
                          >
                            Reset to Auto Zoom
                          </button>
                        </div>
                        </div>
                      )}
                      
                      {/* Remove existing photo */}
                      {idPhoto && !isWebcamActive && (
                        <button
                          type="button"
                          onClick={() => setPhotoConfirmOpen(true)}
                          className="w-full py-3 bg-white border border-rose-200 text-rose-600 rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-rose-50 transition-colors duration-150"
                        >
                          <Trash2 size={18} /> Remove Photo
                        </button>
                      )}
                      {/* Explicit button to proceed on mobile if photo exists but user navigated back */}
                      {idPhoto && !isWebcamActive && (
                        <div className="space-y-2">
                          <button 
                             onClick={savePhoto} 
                            disabled={isPhotoProcessing}
                            className="w-full py-3 bg-emerald-600 text-white rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-emerald-700 transition-colors duration-150 shadow-lg shadow-emerald-100 disabled:opacity-50 disabled:cursor-not-allowed"
                           >
                              <Save size={18} /> Save to Profile
                           </button>
                           <button 
                             onClick={() => setMobileStep('preview')} 
                             className="w-full py-3 bg-blue-50 text-blue-700 border border-blue-100 rounded-xl font-bold flex lg:hidden items-center justify-center gap-2 hover:bg-blue-100 transition-colors duration-150"
                           >
                             Proceed to Preview <ArrowLeft size={16} className="rotate-180" />
                           </button>
                        </div>
                      )}
                   </div>
                </div>

                {/* Right Panel: ID Preview */}
                <div className={`id-modal-preview-panel flex-1 p-6 lg:p-10 flex flex-col items-center justify-start lg:justify-center overflow-y-auto ${mobileStep === 'preview' ? 'block' : 'hidden lg:flex'}`}>
                   {/* Mobile Back Button */}
                   <button 
                      onClick={() => setMobileStep('photo')}
                      className="lg:hidden absolute top-4 left-4 p-2 bg-white text-slate-500 rounded-full shadow-md z-20 flex items-center gap-2 px-4 hover:bg-slate-50"
                   >
                      <ArrowLeft size={16} /> <span className="text-xs font-bold uppercase">Retake Photo</span>
                   </button>

                   <div 
                      className="shrink-0 mb-8 sm:mb-0 mt-8 sm:mt-0"
                   >
                      <div 
                        className="id-card-flip-shell id-card-preview rounded-xl relative overflow-hidden flex flex-col shrink-0 print:shadow-none cursor-pointer ring-4 ring-transparent"
                        onClick={() => setIsIdFlipped(!isIdFlipped)}
                      >
                          {/* Hint Label */}
                          <div className="absolute top-3 right-3 z-30 bg-black/75 text-white px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-widest pointer-events-none flex items-center gap-1">
                            <RotateCw size={10} /> {isIdFlipped ? 'Show Front' : 'Show Back'}
                          </div>

                          <div className="id-card-flip-stage" style={{ transform: `rotateY(${isIdFlipped ? 180 : 0}deg)` }}>
                              {/* FRONT LAYOUT USING IMAGE TEMPLATE */}
                              <div className="id-card-face id-card-face-front absolute inset-0 bg-[url('img/FRONT.jpg')] bg-cover bg-no-repeat bg-center">
                                {/* Photo Area inside the circular watermark box */}
                                <div className="absolute [left:11px] [top:138px] [width:128px] [height:128px] overflow-hidden flex items-center justify-center">
                                  {idPhoto ? (
                                    <ProfilePhoto
                                      src={idPhoto}
                                      name={formatIdDisplayName(idGenerationSenior)}
                                      fallback={
                                        <div className="w-full h-full flex flex-col items-center justify-center p-2 opacity-10">
                                          <User size={48} />
                                        </div>
                                      }
                                    />
                                  ) : (
                                    <div className="w-full h-full flex flex-col items-center justify-center p-2 opacity-10">
                                      <User size={48} />
                                    </div>
                                  )}
                                </div>

                                {/* Draggable Values */}
                                <div className="absolute inset-0 z-20" onClick={() => setSelectedField(null)}>
                                  <DraggableLabel 
                                    id="name" 
                                    text={formatIdDisplayName(idGenerationSenior)} 
                                    config={textConfig.name} 
                                    updateConfig={updateTextConfig}
                                    isSelected={selectedField === 'name'}
                                    setSelected={setSelectedField}
                                    className="font-black text-slate-900 uppercase"
                                  />
                                  
                                  <DraggableLabel 
                                    id="barangay" 
                                    text={`Brgy. ${idGenerationSenior.barangay}`} 
                                    config={textConfig.barangay} 
                                    updateConfig={updateTextConfig}
                                    isSelected={selectedField === 'barangay'}
                                    setSelected={setSelectedField}
                                    className="font-black text-slate-900 uppercase"
                                  />
                                  
                                  <DraggableLabel 
                                    id="city" 
                                    text="Pagsanjan, Laguna" 
                                    config={textConfig.city} 
                                    updateConfig={updateTextConfig}
                                    isSelected={selectedField === 'city'}
                                    setSelected={setSelectedField}
                                    className="font-black text-slate-900 uppercase"
                                  />
                                  
                                  <DraggableLabel 
                                    id="age" 
                                    text={String(idGenerationSenior.age)} 
                                    config={textConfig.age} 
                                    updateConfig={updateTextConfig}
                                    isSelected={selectedField === 'age'}
                                    setSelected={setSelectedField}
                                    className="font-black text-slate-900"
                                  />
                                  
                                  <DraggableLabel 
                                    id="dob" 
                                    text={idGenerationSenior.dateOfBirth 
                                      ? new Date(idGenerationSenior.dateOfBirth).toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric' })
                                      : 'N/A'}
                                    config={textConfig.dob} 
                                    updateConfig={updateTextConfig}
                                    isSelected={selectedField === 'dob'}
                                    setSelected={setSelectedField}
                                    className="font-black text-slate-900"
                                  />
                                  
                                  <DraggableLabel 
                                    id="gender" 
                                    text={(idGenerationSenior as any).sex || idGenerationSenior.gender} 
                                    config={textConfig.gender} 
                                    updateConfig={updateTextConfig}
                                    isSelected={selectedField === 'gender'}
                                    setSelected={setSelectedField}
                                    className="font-black text-slate-900 uppercase"
                                  />
                                  
                                  <DraggableLabel 
                                    id="dateIssued" 
                                    text={new Date().toLocaleDateString('en-US', { month: 'numeric', day: 'numeric', year: 'numeric' })}
                                    config={textConfig.dateIssued} 
                                    updateConfig={updateTextConfig}
                                    isSelected={selectedField === 'dateIssued'}
                                    setSelected={setSelectedField}
                                    className="font-black text-slate-900"
                                  />

                                  <DraggableLabel 
                                    id="id" 
                                    text={idGenerationSenior.id} 
                                    config={textConfig.id} 
                                    updateConfig={updateTextConfig}
                                    isSelected={selectedField === 'id'}
                                    setSelected={setSelectedField}
                                    className="font-black text-rose-600 tracking-tighter"
                                  />
                                </div>
                              </div>

                              {/* BACK LAYOUT USING IMAGE TEMPLATE - BLANK */}
                              <div className="id-card-face id-card-face-back absolute inset-0 bg-[url('img/BACK.jpg')] bg-cover bg-no-repeat bg-center">
                              </div>
                          </div>
                      </div>
                   </div>

                   <div className="mt-4 w-full sm:w-auto">
                     <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
                       <button
                         onClick={handlePrint}
                         className="w-full sm:w-auto px-8 py-4 bg-slate-900 text-white rounded-xl font-bold flex items-center justify-center gap-3 hover:bg-slate-800 active:scale-[0.98] transition-[transform,background-color,box-shadow] duration-200 shadow-xl"
                       >
                          <Printer size={18} /> Print Card
                       </button>
                     </div>
                     <p className="mt-2 text-center sm:text-left text-[10px] font-bold uppercase tracking-widest text-slate-400">
                       A4 photo paper · print at 100% / Actual Size
                     </p>
                   </div>
                </div>
             </div>
          </>
        )}
      </ModalShell>

      {/* Senior Profile Modal (Edit) */}
      <ModalShell
        open={Boolean(selectedSenior)}
        onClose={isProcessing ? undefined : () => setSelectedSenior(null)}
        closeOnEscape={!isProcessing}
        closeOnBackdrop={!isProcessing}
        ariaLabel="Edit Member Profile"
        backdropClassName="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/55 overflow-y-auto"
        panelClassName="bg-white rounded-2xl w-full max-w-3xl shadow-2xl overflow-hidden flex flex-col my-auto max-h-full border border-slate-200"
      >
        {selectedSenior && (
          <>
            <div className="p-6 md:px-8 md:py-6 border-b border-slate-100 flex items-center justify-between bg-white z-10">
              <div className="flex items-center gap-4">
                <div className="p-2.5 bg-blue-50 text-blue-600 rounded-xl border border-blue-100/50">
                  <User size={20} />
                </div>
                <div>
                  <h3 className="text-xl md:text-2xl font-black text-slate-900 tracking-tight">Edit Member Profile</h3>
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{getMemberOscaId(selectedSenior)}</p>
                </div>
              </div>
              <button type="button" aria-label="Close edit profile dialog" onClick={() => setSelectedSenior(null)} className="p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 rounded-full transition-colors"><X size={20} /></button>
            </div>
            <div className="overflow-y-auto p-6 md:p-8">
              <div className="flex flex-col md:flex-row gap-8 mb-10 items-start">
                {selectedSenior.idPhoto ? (
                  <ProfilePhoto
                    src={selectedSenior.idPhoto}
                    name={selectedSenior.name}
                    alt={selectedSenior.name}
                    className="w-24 h-24 md:w-32 md:h-32 rounded-2xl object-cover shadow-sm border border-slate-200 mx-auto md:mx-0 bg-slate-50"
                    fallback={
                      <div className="w-24 h-24 md:w-32 md:h-32 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center text-3xl md:text-4xl font-black shrink-0 border border-slate-200 shadow-sm mx-auto md:mx-0">
                        {selectedSenior.name.split(' ').map(n => n[0]).join('')}
                      </div>
                    }
                  />
                ) : (
                  <div className="w-24 h-24 md:w-32 md:h-32 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center text-3xl md:text-4xl font-black shrink-0 border border-slate-200 shadow-sm mx-auto md:mx-0">
                    {selectedSenior.name.split(' ').map(n => n[0]).join('')}
                  </div>
                )}
                <div className="flex-1 space-y-4 text-center md:text-left w-full pt-2">
                  <div>
                    <h2 className="text-2xl md:text-3xl font-black text-slate-900 leading-tight mb-2 tracking-tight">{formatIdDisplayName(selectedSenior)}</h2>
                    <div className="flex flex-wrap gap-2 justify-center md:justify-start">
                      <span className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest ${
                        selectedSenior.status === 'Active' ? 'bg-emerald-50 text-emerald-600 border border-emerald-100' : 'bg-slate-50 text-slate-600 border border-slate-200'
                      }`}>{selectedSenior.status}</span>
                    </div>
                  </div>
                  <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Registration Date</p>
                    <p className="text-sm font-bold text-slate-800">{selectedSenior.joinedDate}</p>
                  </div>
                </div>
              </div>
              <div className="space-y-6">
                <div>
                  <h4 className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-slate-400 mb-4 pb-2 border-b border-slate-100"><Edit2 size={12} /> Edit Information</h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="md:col-span-2">
                      <label htmlFor="edit-oscaId" className="text-[10px] font-bold uppercase tracking-widest text-blue-500 mb-1 block pl-1">OSCA ID (Can be updated)</label>
                      <input id="edit-oscaId" name="oscaId" type="text" value={editFormData.oscaId || ''} onChange={e => setEditFormData(prev => ({ ...prev, oscaId: e.target.value }))} className="w-full px-3 py-2.5 rounded-lg text-sm bg-blue-50/50 border border-blue-200 hover:bg-blue-50 hover:border-blue-300 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-[border-color,background-color] duration-150 font-semibold text-blue-900 outline-none" />
                      <AvailableOscaIdPicker
                        open={Boolean(selectedSenior)}
                        value={editFormData.oscaId || ''}
                        onSelect={(oscaId) => setEditFormData(prev => ({ ...prev, oscaId }))}
                        collapsible
                        accent="blue"
                      />
                    </div>
                    <div>
                      <label htmlFor="edit-firstName" className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-1 block pl-1">First Name</label>
                      <input id="edit-firstName" name="firstName" type="text" value={editFormData.firstName || ''} onChange={e => setEditFormData(prev => ({ ...prev, firstName: e.target.value.replace(/[^a-zA-Z\s\-ñÑ\.]/g, '') }))} className="w-full px-3 py-2.5 rounded-lg text-sm bg-slate-50 border border-slate-200 hover:bg-slate-100 hover:border-slate-300 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-[border-color,background-color] duration-150 font-semibold text-slate-900 outline-none" />
                    </div>
                    <div>
                      <label htmlFor="edit-middleName" className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-1 block pl-1">Middle Name</label>
                      <input id="edit-middleName" name="middleName" type="text" value={editFormData.middleName || ''} onChange={e => setEditFormData(prev => ({ ...prev, middleName: e.target.value.replace(/[^a-zA-Z\s\-ñÑ\.]/g, '') }))} className="w-full px-3 py-2.5 rounded-lg text-sm bg-slate-50 border border-slate-200 hover:bg-slate-100 hover:border-slate-300 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-[border-color,background-color] duration-150 font-semibold text-slate-900 outline-none" />
                    </div>
                    <div>
                      <label htmlFor="edit-lastName" className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-1 block pl-1">Last Name</label>
                      <input id="edit-lastName" name="lastName" type="text" value={editFormData.lastName || ''} onChange={e => setEditFormData(prev => ({ ...prev, lastName: e.target.value.replace(/[^a-zA-Z\s\-ñÑ\.]/g, '') }))} className="w-full px-3 py-2.5 rounded-lg text-sm bg-slate-50 border border-slate-200 hover:bg-slate-100 hover:border-slate-300 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-[border-color,background-color] duration-150 font-semibold text-slate-900 outline-none" />
                    </div>
                    <div>
                      <label htmlFor="edit-extensionName" className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-1 block pl-1">Extension Name</label>
                      <select id="edit-extensionName" name="extensionName" value={editFormData.extensionName || ''} onChange={e => setEditFormData(prev => ({ ...prev, extensionName: e.target.value }))} className="w-full px-3 py-2.5 rounded-lg text-sm bg-slate-50 border border-slate-200 hover:bg-slate-100 hover:border-slate-300 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-[border-color,background-color] duration-150 font-semibold text-slate-900 outline-none appearance-none">
                        <option value="">None</option>
                        {getExtensionSelectOptions(editFormData.extensionName).map((option) => (
                          <option key={option} value={option}>{option}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="edit-dateOfBirth" className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-1 block pl-1">Birthday</label>
                      <input id="edit-dateOfBirth" name="dateOfBirth" type="date" value={editFormData.dateOfBirth || ''} onChange={e => setEditFormData(prev => ({ ...prev, dateOfBirth: e.target.value }))} className="w-full px-3 py-2.5 rounded-lg text-sm bg-slate-50 border border-slate-200 hover:bg-slate-100 hover:border-slate-300 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-[border-color,background-color] duration-150 font-semibold text-slate-900 outline-none" />
                    </div>
                    <div>
                      <label htmlFor="edit-pensionStatus" className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-1 block pl-1">Pension Status</label>
                      <select id="edit-pensionStatus" name="pensionStatus" value={editFormData.pensionStatus || ''} onChange={e => setEditFormData(prev => ({ ...prev, pensionStatus: e.target.value }))} className="w-full px-3 py-2.5 rounded-lg text-sm bg-slate-50 border border-slate-200 hover:bg-slate-100 hover:border-slate-300 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-[border-color,background-color] duration-150 font-semibold text-slate-900 outline-none appearance-none">
                        <option value="Indigent">Indigent</option>
                        <option value="Pensioner">Pensioner</option>
                        <option value="National Social Pensioner">National Social Pensioner</option>
                        <option value="Local Social Pensioner">Local Social Pensioner</option>
                        <option value="None">None</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="edit-barangay" className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-1 block pl-1">Barangay</label>
                      <select id="edit-barangay" name="barangay" value={editFormData.barangay || ''} onChange={e => setEditFormData(prev => ({ ...prev, barangay: e.target.value }))} className="w-full px-3 py-2.5 rounded-lg text-sm bg-slate-50 border border-slate-200 hover:bg-slate-100 hover:border-slate-300 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-[border-color,background-color] duration-150 font-semibold text-slate-900 outline-none appearance-none">
                        {barangays.map(b => <option key={b} value={b}>{b}</option>)}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="edit-contactNumber" className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-1 block pl-1">Contact Number</label>
                      <input id="edit-contactNumber" name="contactNumber" type="text" value={editFormData.contactNumber || ''} maxLength={13} onChange={e => setEditFormData(prev => ({ ...prev, contactNumber: filterPhoneNumber(e.target.value) }))} className="w-full px-3 py-2.5 rounded-lg text-sm bg-slate-50 border border-slate-200 hover:bg-slate-100 hover:border-slate-300 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-[border-color,background-color] duration-150 font-semibold text-slate-900 outline-none" />
                    </div>
                    <div className="md:col-span-2">
                      <label htmlFor="edit-streetAddress" className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-1 block pl-1">Street Address</label>
                      <input id="edit-streetAddress" name="streetAddress" type="text" value={editFormData.streetAddress || ''} onChange={e => setEditFormData(prev => ({ ...prev, streetAddress: e.target.value }))} className="w-full px-3 py-2.5 rounded-lg text-sm bg-slate-50 border border-slate-200 hover:bg-slate-100 hover:border-slate-300 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-[border-color,background-color] duration-150 font-semibold text-slate-900 outline-none" />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="p-6 border-t border-slate-100 bg-slate-50 flex items-center justify-end gap-3 z-10 flex-wrap">
              <button onClick={() => setSelectedSenior(null)} className="py-2.5 px-5 rounded-xl border border-slate-200 text-slate-600 font-bold text-sm hover:bg-white hover:border-slate-300 transition-[transform,background-color,border-color] duration-150 active:scale-[0.98] outline-none focus:ring-2 focus:ring-slate-200 flex-1 md:flex-none">Cancel</button>
              <button
                disabled={isProcessing}
                onClick={async () => {
                  setIsProcessing(true);
                  try {
                    const res = await seniorsAPI.update(selectedSenior.id, editFormData);
                    notify("Profile updated successfully.", "success");
                    const updatedSenior = res?.senior || {};
                    // Immediately update local registry state so table reflects changes without delay
                    setSeniors(prev => prev.map(s => {
                      if (s.id === selectedSenior.id || (s.oscaId && s.oscaId === selectedSenior.oscaId)) {
                        const newExt = editFormData.extensionName !== undefined ? editFormData.extensionName : s.extensionName;
                        const newFirst = editFormData.firstName !== undefined ? editFormData.firstName : s.firstName;
                        const newMiddle = editFormData.middleName !== undefined ? editFormData.middleName : s.middleName;
                        const newLast = editFormData.lastName !== undefined ? editFormData.lastName : s.lastName;
                        const computedName = updatedSenior.name || [newFirst, newMiddle, newLast, newExt].filter(Boolean).join(' ');
                        return {
                          ...s,
                          ...updatedSenior,
                          firstName: newFirst,
                          middleName: newMiddle,
                          lastName: newLast,
                          extensionName: newExt,
                          name: computedName,
                          dateOfBirth: editFormData.dateOfBirth || s.dateOfBirth,
                          pensionStatus: editFormData.pensionStatus || s.pensionStatus,
                          barangay: editFormData.barangay || s.barangay,
                          streetAddress: editFormData.streetAddress || s.streetAddress,
                          contactNumber: editFormData.contactNumber || s.contactNumber,
                        };
                      }
                      return s;
                    }));
                    if (idGenerationSenior && (idGenerationSenior.id === selectedSenior.id || idGenerationSenior.oscaId === selectedSenior.oscaId)) {
                      setIdGenerationSenior((prev: any) => prev ? {
                        ...prev,
                        ...updatedSenior,
                        extensionName: editFormData.extensionName !== undefined ? editFormData.extensionName : prev.extensionName,
                        firstName: editFormData.firstName !== undefined ? editFormData.firstName : prev.firstName,
                        middleName: editFormData.middleName !== undefined ? editFormData.middleName : prev.middleName,
                        lastName: editFormData.lastName !== undefined ? editFormData.lastName : prev.lastName,
                      } : prev);
                    }
                    setSelectedSenior(null);
                    fetchSeniors(false, true);
                  } catch (error: any) {
                    console.error(error); notify("Failed to update profile.", "error");
                  } finally {
                    setIsProcessing(false);
                  }
                }}
                className="py-2.5 px-6 rounded-xl bg-systemBlue text-white font-bold text-sm hover:bg-blue-800 transition-[transform,background-color,box-shadow] duration-150 active:scale-[0.98] outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1 shadow-md hover:shadow-lg flex items-center justify-center gap-2 flex-1 md:flex-none disabled:opacity-70 disabled:shadow-none"
              >
                {isProcessing ? <Loader2 size={16} className="animate-spin" /> : <Edit2 size={16} />}
                {isProcessing ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </>
        )}
      </ModalShell>

      {/* View Information & Documents Modal */}
      <ModalShell
        open={viewModalOpen}
        onClose={closeViewModal}
        closeOnBackdrop
        ariaLabel="Member Details"
        backdropClassName="fixed inset-0 z-[60] flex items-center justify-center p-4 md:p-6 bg-slate-900/55"
        panelClassName="bg-white w-full max-w-4xl max-h-[90vh] rounded-2xl shadow-2xl overflow-hidden flex flex-col border border-slate-200"
      >
            <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-white z-10">
              <div className="flex items-center gap-4">
                <div className="p-2.5 bg-blue-50 text-blue-600 rounded-xl border border-blue-100/50">
                  <Eye size={20} />
                </div>
                <div>
                  <h3 className="text-xl md:text-2xl font-black text-slate-900 tracking-tight">Member Details</h3>
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">View information and documents</p>
                </div>
              </div>
              <button 
                type="button"
                aria-label="Close member details"
                onClick={closeViewModal}
                className="p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 rounded-full transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 md:p-8">
              {fetchingDetails ? (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 skeleton-pulse" aria-busy="true" aria-label="Loading member details">
                  <div className="lg:col-span-1 space-y-6">
                    <Skeleton.Rect className="aspect-square w-full rounded-2xl" />
                    <div className="space-y-2.5">
                      <Skeleton.Text className="h-6 w-3/4" />
                      <Skeleton.Text className="h-4 w-1/2" />
                      <Skeleton.Badge className="h-6 w-24" />
                    </div>
                  </div>
                  <div className="lg:col-span-2 space-y-6">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {[0, 1, 2, 3, 4, 5].map((i) => (
                        <Skeleton.Rect key={i} className="h-16 w-full rounded-xl" />
                      ))}
                    </div>
                    <Skeleton.Rect className="h-28 w-full rounded-2xl" />
                  </div>
                </div>
              ) : selectedSeniorForView ? (
                <div className="space-y-12 motion-fade-in">
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                    <div className="lg:col-span-1 space-y-6">
                      <div className="aspect-square rounded-2xl bg-slate-50 border border-slate-200 shadow-sm overflow-hidden relative">
                        {selectedSeniorForView.idPhoto ? (
                          <ProfilePhoto
                            src={selectedSeniorForView.idPhoto}
                            name={`${selectedSeniorForView.firstName || ''} ${selectedSeniorForView.lastName || ''}`.trim()}
                            fallback={
                              <div className="w-full h-full flex items-center justify-center bg-slate-100 text-slate-400 text-5xl font-black">
                                {selectedSeniorForView.firstName?.[0]}{selectedSeniorForView.lastName?.[0]}
                              </div>
                            }
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-slate-100 text-slate-400 text-5xl font-black">
                            {selectedSeniorForView.firstName?.[0]}{selectedSeniorForView.lastName?.[0]}
                          </div>
                        )}
                        <div className="absolute top-4 right-4">
                           <span className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest shadow-sm ${
                            selectedSeniorForView.status === 'Active' ? 'bg-emerald-50 text-emerald-600 border border-emerald-100' : 'bg-rose-50 text-rose-600 border border-rose-100'
                          }`}>{selectedSeniorForView.status}</span>
                        </div>
                      </div>
                      
                      <div className="space-y-1 text-center lg:text-left">
                        <h2 className="text-2xl font-black text-slate-900 leading-none tracking-tight">
                          {formatIdDisplayName(selectedSeniorForView)}
                        </h2>
                        <p className="text-blue-600 font-bold text-[10px] uppercase tracking-widest">{selectedSeniorForView.oscaId}</p>
                      </div>
                      
                      <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Date Joined</p>
                        <p className="text-slate-800 font-bold text-sm">{selectedSeniorForView.joinedDate}</p>
                      </div>
                    </div>

                    <div className="lg:col-span-2 space-y-8">
                       <section>
                         <h4 className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-slate-400 mb-4 pb-2 border-b border-slate-100">
                           <User size={12} /> Personal Information
                         </h4>
                         <div className="grid grid-cols-2 gap-y-6 gap-x-4">
                            <InfoField label="Sex" value={selectedSeniorForView.sex} />
                            <InfoField label="Age" value={`${selectedSeniorForView.age} Years Old`} />
                            <InfoField label="Date of Birth" value={new Date(selectedSeniorForView.dateOfBirth).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })} />
                            <InfoField label="Place of Birth" value={selectedSeniorForView.placeOfBirth} />
                            <InfoField label="Marital Status" value={selectedSeniorForView.civilStatus || 'N/A'} />
                            <InfoField label="Pension Status" value={mapPensionStatus(selectedSeniorForView.pensionStatus)} />
                            <InfoField label="RRN" value={selectedSeniorForView.rrn || 'None'} />
                            <InfoField label="National ID" value={selectedSeniorForView.nationalId || 'None'} />
                            <InfoField label="Community Tax No." value={selectedSeniorForView.communityTaxNumber || 'None'} />
                            <InfoField label="CTC Issued On" value={selectedSeniorForView.issuedOn || 'None'} />
                            <InfoField label="CTC Issued At" value={selectedSeniorForView.issuedAt || 'None'} />
                         </div>
                       </section>

                       <section>
                         <h4 className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-slate-400 mb-4 pb-2 border-b border-slate-100">
                           <MapPin size={12} /> Contact & Location
                         </h4>
                         <div className="grid grid-cols-2 gap-y-6 gap-x-4">
                            <InfoField label="Barangay" value={selectedSeniorForView.barangay} />
                            <InfoField label="Street Address" value={selectedSeniorForView.streetAddress} className="col-span-2" />
                            <InfoField label="Contact Number" value={selectedSeniorForView.contactNumber || 'None'} />
                            <InfoField label="Emergency Contact" value={selectedSeniorForView.emergencyContact || 'None'} />
                         </div>
                       </section>

                       <section>
                         <h4 className="flex items-center justify-between text-[10px] font-black uppercase tracking-widest text-slate-400 mb-4 pb-2 border-b border-slate-100">
                           <span className="flex items-center gap-2">
                             <Users size={12} /> Family Information
                           </span>
                           <span className="px-2 py-0.5 rounded-full bg-slate-100 text-[10px] text-slate-600 font-black">
                             {selectedSeniorForView.familyMembers?.length || 0} MEMBERS
                           </span>
                         </h4>
                         {selectedSeniorForView.familyMembers && selectedSeniorForView.familyMembers.length > 0 ? (
                           <div className="space-y-4">
                             {selectedSeniorForView.familyMembers.map((member: any, idx: number) => (
                               <div key={idx} className="p-4 rounded-2xl bg-slate-50 border border-slate-100 flex flex-col sm:grid sm:grid-cols-3 gap-y-3 gap-x-6">
                                  <div className="col-span-full border-b border-slate-200/50 pb-2 mb-1 flex items-center justify-between">
                                    <p className="font-black text-blue-900 flex items-center gap-2">
                                      <span className="w-5 h-5 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center text-[10px] font-black">{idx + 1}</span>
                                      {member.name}
                                    </p>
                                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 bg-white px-2 py-0.5 rounded-lg border border-slate-100">{member.relationship}</span>
                                  </div>
                                  <div>
                                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-0.5">Age</p>
                                    <p className="text-xs font-bold text-slate-700">{member.age} yrs</p>
                                  </div>
                                  <div>
                                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-0.5">Status</p>
                                    <p className="text-xs font-bold text-slate-700">{member.civil_status}</p>
                                  </div>
                                  <div>
                                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-0.5">Occupation</p>
                                    <p className="text-xs font-bold text-slate-700 truncate">{member.occupation || 'N/A'}</p>
                                  </div>
                               </div>
                             ))}
                           </div>
                         ) : (
                           <div className="p-8 py-10 rounded-3xl bg-slate-50/50 border border-dashed border-slate-200 flex flex-col items-center justify-center text-slate-400">
                             <Users size={24} className="opacity-20 mb-2" />
                             <p className="text-xs font-bold italic tracking-wide">No family members listed</p>
                           </div>
                         )}
                       </section>
                    </div>
                  </div>

                  <section>
                    <h4 className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-slate-400 mb-6 pb-2 border-b border-slate-100">
                      <FileText size={12} /> Uploaded Documents
                    </h4>
                    {selectedSeniorForView.documents && selectedSeniorForView.documents.length > 0 ? (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {selectedSeniorForView.documents.map((doc: any) => (
                          <a 
                            key={doc.id}
                            href={seniorsAPI.getDocumentUrl(selectedSeniorForView.oscaId, doc.id)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-4 p-4 rounded-2xl border-2 border-slate-50 hover:border-blue-100 hover:bg-blue-50/30 transition-[border-color,background-color] duration-150 group w-full text-left"
                          >
                            <div className="w-12 h-12 rounded-xl bg-slate-100 group-hover:bg-blue-100 flex items-center justify-center text-slate-400 group-hover:text-blue-600 transition-colors">
                              <FileText size={24} />
                            </div>
                            <div className="flex-1 overflow-hidden">
                              <p className="font-black text-slate-800 truncate">{doc.type}</p>
                              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-tight">{doc.fileName}</p>
                            </div>
                            <div className="w-10 h-10 rounded-full flex items-center justify-center text-slate-300 group-hover:text-blue-500">
                              <Eye size={20} />
                            </div>
                          </a>
                        ))}
                      </div>
                    ) : (
                      <div className="p-10 rounded-[2rem] border-2 border-dashed border-slate-100 flex flex-col items-center justify-center text-slate-400 space-y-2">
                        <FileText size={40} className="opacity-20" />
                        <p className="font-bold text-sm">No documents uploaded for this member</p>
                      </div>
                    )}
                  </section>

                  <SeniorHistorySection
                    seniorId={getMemberOscaId(selectedSeniorForView)}
                    notify={notify}
                  />
                </div>
              ) : (
                <div className="h-64 flex items-center justify-center text-slate-400 font-bold">
                  No data available
                </div>
              )}
            </div>

            <div className="p-6 border-t border-slate-100 bg-white flex justify-end">
              <button 
                type="button"
                onClick={closeViewModal}
                className="py-2.5 px-6 rounded-xl border border-slate-200 text-slate-600 font-bold text-sm hover:bg-slate-50 hover:border-slate-300 transition-colors duration-150"
              >
                Close View
              </button>
            </div>
      </ModalShell>

      {/* Confirm Action Modal */}
      <ConfirmModal
        isOpen={confirmState.isOpen}
        title={confirmState.type === 'Delete' ? 'Permanently Delete Record?' : 'Mark as Deceased?'}
        message={
          confirmState.type === 'Delete' 
            ? `Are you sure you want to remove ${confirmState.senior?.name} from the registry? This action is irreversible.`
            : `Are you sure you want to mark ${confirmState.senior?.name} as deceased? This will deactivate their ID and stop all benefits.`
        }
        variant={confirmState.type === 'Delete' ? 'danger' : 'warning'}
        confirmLabel={confirmState.type === 'Delete' ? 'Delete Record' : 'Confirm Status Change'}
        onConfirm={handleAction}
        onCancel={() => setConfirmState({ isOpen: false, type: null, senior: null })}
        loading={isProcessing}
      />

      {/* Confirm Photo Removal Modal */}
      <ConfirmModal
        isOpen={photoConfirmOpen}
        title="Remove Profile Photo?"
        message={`Are you sure you want to remove the profile photo${idGenerationSenior ? ` for ${formatIdDisplayName(idGenerationSenior)}` : ''}? The member record stays intact.`}
        variant="danger"
        confirmLabel="Remove Photo"
        onConfirm={confirmDeletePhoto}
        onCancel={() => setPhotoConfirmOpen(false)}
        loading={isDeletingPhoto}
      />
    </div>
  );
};

export default MemberRegistry;

