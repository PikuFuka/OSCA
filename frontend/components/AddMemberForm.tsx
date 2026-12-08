
import React, { useState, useEffect } from 'react';
import { 
  User, Save, MapPin, FileText, 
  ArrowRight, ArrowLeft, Check, CheckCircle,
  Calendar, Phone, Home, CreditCard,
  UserPlus, UserCheck, HeartPulse, FileCheck, AlertCircle,
  SearchCheck, Users, Plus, Trash2, GraduationCap, Briefcase, Banknote,
  Wallet, Sparkles, Home as HomeIcon, UploadCloud, Paperclip, File as FileIcon,
  Lock, Eye, EyeOff, Clock, RefreshCw, Inbox, Loader2
} from 'lucide-react';
import { BARANGAYS, CurrentUser, ViewType } from '../types';
import { seniorsAPI, requestsAPI, authAPI } from '../services/api';
import ConfirmModal from './ConfirmModal';
import DuplicateRecordModal from './DuplicateRecordModal';
import TransitionWrapper from './TransitionWrapper';
import Skeleton from './Skeleton';
import { FormSkeleton } from './skeletons';
import { ProfilePhoto } from '../shared/components/ProfilePhoto';
import { DRAFT_KEY_PREFIX } from '../utils/draftStorage';
import { emitValidationToast, ValidationFieldError } from '../utils/toastBus';

interface FormProps {
  onSuccess: () => void;
  onCancel?: () => void;
  currentUser?: CurrentUser;
  notify: (message: string, type: 'success' | 'error' | 'warning' | 'info') => void;
  setView?: (view: ViewType) => void;
}

type ApplicationMode = 'selection' | 'form';
type ApplicantType = 'new' | 'existing';

interface FamilyMember {
  name: string;
  relationship: string;
  age: string;
  civilStatus: string;
  education: string;
  occupation: string;
  income: string;
}

type UppercaseFormField =
  | 'oscaId'
  | 'lastName'
  | 'firstName'
  | 'middleName'
  | 'placeOfBirth'
  | 'streetAddress'
  | 'rrn'
  | 'nationalId'
  | 'mothersMaidenName'
  | 'emergencyName'
  | 'communityTaxNumber'
  | 'issuedAt';

const hasDraftContent = (data: {
  oscaId: string;
  lastName: string;
  firstName: string;
  middleName: string;
  dateOfBirth: string;
  streetAddress: string;
  contactNumber: string;
  emergencyName: string;
  familyMembers: FamilyMember[];
}): boolean =>
  Boolean(
    data.oscaId.trim() ||
      data.lastName.trim() ||
      data.firstName.trim() ||
      data.middleName.trim() ||
      data.dateOfBirth.trim() ||
      data.streetAddress.trim() ||
      data.contactNumber.trim() ||
      data.emergencyName.trim() ||
      data.familyMembers.length > 0
  );

const AddMemberForm: React.FC<FormProps> = ({ onSuccess, onCancel, currentUser, notify, setView }) => {
  const [mode, setMode] = useState<ApplicationMode>('selection');
  const [applicantType, setApplicantType] = useState<ApplicantType>('new');
  const [step, setStep] = useState(1);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [isMatchFound, setIsMatchFound] = useState(false);
  const [loading, setLoading] = useState(false);
  const [initLoading, setInitLoading] = useState(false);
  const [draftRestored, setDraftRestored] = useState(false);
  const draftHydratedRef = React.useRef(false);
  
  // Password visibility toggle
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  
  // Confirmation state
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  // Duplicate record state
  const [duplicateData, setDuplicateData] = useState<any>(null);
  const [isDuplicateOpen, setIsDuplicateOpen] = useState(false);
  const [postDeleteRedirect, setPostDeleteRedirect] = useState(false);
  
  // Recent accounts state
  const [recentSeniors, setRecentSeniors] = useState<any[]>([]);
  const [loadingRecent, setLoadingRecent] = useState(false);

  const isPublicUser = !currentUser;
  const isSeniorRole = currentUser?.role === 'Senior';
  const draftStorageKey = `${DRAFT_KEY_PREFIX}${currentUser ? `${currentUser.role}_${currentUser.id}` : 'public'}`;

  const clearCurrentDraft = () => {
    try {
      sessionStorage.removeItem(draftStorageKey);
    } catch {
      // Ignore storage errors
    }
    setDraftRestored(false);
  };

  const handleDiscardDraft = () => {
    clearCurrentDraft();
    resetFormForNewApplicant();
    setStep(1);
    setFieldErrors({});
    setIsMatchFound(false);
    if (!isPublicUser && !isSeniorRole) {
      setMode('selection');
    }
    notify('Saved registration draft discarded.', 'info');
  };

  const fetchRecentSeniors = async () => {
    // The recent-accounts rail is a staff registration aid; seniors lack
    // permission to list the registry, so skip the admin-only request.
    if (isPublicUser || isSeniorRole) return;
    setLoadingRecent(true);
    try {
      const response = await seniorsAPI.getAll({ per_page: 5, fresh: true, sort: 'created_at', order: 'desc' });
      const seniors = response.data || response || [];
      setRecentSeniors(seniors.slice(0, 5));
    } catch (error) {
      // Silent fail on fetch
    } finally {
      setLoadingRecent(false);
    }
  };

  useEffect(() => {
    if (mode === 'selection' && !isPublicUser && !isSeniorRole) {
      fetchRecentSeniors();
    }
  }, [mode, isPublicUser, isSeniorRole]);
  
  const [formData, setFormData] = useState({
    oscaId: '',
    lastName: '',
    firstName: '',
    middleName: '',
    extensionName: '',
    dateOfBirth: '',
    age: '',
    sex: 'Male', // Default
    placeOfBirth: '',
    streetAddress: '',
    barangay: BARANGAYS[0],
    contactNumber: '',
    pensionStatus: 'Indigent', // Default
    rrn: '',
    nationalId: '',
    mothersMaidenName: '',
    communityTaxNumber: '',
    issuedOn: '',
    issuedAt: '',
    emergencyName: '',
    emergencyContact: '',
    // Password for senior portal access
    password: '',
    confirmPassword: '',
    // Family Members only
    familyMembers: [] as FamilyMember[]
  });

  // Actual file objects for upload
  const [actualFiles, setActualFiles] = useState<{ [key: string]: File | null }>({
    birthCert: null,
    cedula: null,
    idPicture: null,
    brgyCert: null
  });

  // Mock state for file uploads (just storing filenames for UI)
  const [uploadedFiles, setUploadedFiles] = useState<{ [key: string]: string | null }>({
    birthCert: null,
    cedula: null,
    idPicture: null,
    brgyCert: null
  });

  // Temporary state for adding a family member
  const [tempMember, setTempMember] = useState<FamilyMember>({
    name: '', relationship: '', age: '', civilStatus: '', education: '', occupation: '', income: ''
  });

  const passwordHasMin = formData.password.length >= 8;
  const passwordHasNumber = /[0-9]/.test(formData.password);
  const passwordHasSpecial = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(formData.password);
  const isPasswordRuleComplete = passwordHasMin && passwordHasNumber && passwordHasSpecial;
  const nextPasswordRequirement = !passwordHasMin
    ? 'At least 8 characters'
    : !passwordHasNumber
    ? 'Contains a number'
    : !passwordHasSpecial
    ? 'Contains a special character'
    : 'All password requirements met';

  const normalizeUppercaseValue = (value: string) => value.toUpperCase();
  const filterLettersAndHyphen = (val: string) => val.replace(/[^a-zA-Z\s\-ñÑ\.]/g, '');
  const filterLettersAndLocation = (val: string) => val.replace(/[^a-zA-Z\s\-ñÑ\.,]/g, '');
  const filterNumbersAndHyphen = (val: string) => val.replace(/[^0-9\-]/g, '');
  const filterPhoneNumber = (val: string) => {
    const cleaned = val.replace(/[^0-9\-]/g, '');
    let digitCount = 0;
    let result = '';

    for (const character of cleaned) {
      if (character >= '0' && character <= '9') {
        if (digitCount < 11) {
          digitCount++;
          result += character;
        }
      } else if (character === '-' && digitCount < 11 && result.length > 0 && !result.endsWith('-')) {
        result += character;
      }
    }

    return result;
  };

  // Spatial Navigation State
  const [touchStart, setTouchStart] = useState<number | null>(null);
  
  const handleTouchStart = (e: React.TouchEvent) => {
    setTouchStart(e.targetTouches[0].clientX);
  };
  
  const handleTouchMove = (e: React.TouchEvent) => {
    if (touchStart === null) return;
    const currentTouch = e.targetTouches[0].clientX;
    const diff = touchStart - currentTouch;
    
    if (diff > 50) {
      if (step < 5) handleNextStep();
      setTouchStart(null);
    } else if (diff < -50) {
      if (step > 1) handleBack();
      setTouchStart(null);
    }
  };

  const CARD_WIDTH = 'min(980px, 94vw)';
  const CARD_GAP = '24px';

  // Auto-height + cross-slide: outgoing step fades/slides out in place while incoming settles at 60fps
  const getCardStyle = (index: number): React.CSSProperties => {
    const isCurrent = step === index;
    const offsetX = isCurrent ? 0 : index > step ? 18 : -18;
    return {
      width: `calc(${CARD_WIDTH})`,
      maxWidth: '100%',
      margin: '0 auto',
      position: isCurrent ? 'relative' : 'absolute',
      top: isCurrent ? undefined : 0,
      left: isCurrent ? undefined : 0,
      right: isCurrent ? undefined : 0,
      opacity: isCurrent ? 1 : 0,
      visibility: isCurrent ? 'visible' : 'hidden',
      transform: `translate3d(${offsetX}px, 0, 0)`,
      boxShadow: isCurrent ? '0 12px 40px -12px rgba(0,0,0,0.08)' : 'none',
      pointerEvents: isCurrent ? 'auto' : 'none',
      transition: `transform var(--motion-slow) var(--ease-out), opacity var(--motion-base) var(--ease-out), visibility 0s linear ${isCurrent ? '0ms' : 'var(--motion-base)'}`,
    };
  };

  const getTrackStyle = (): React.CSSProperties => ({
    position: 'relative',
    display: 'block',
    width: '100%',
    minHeight: 0,
  });


  const clearFieldError = (field: string) => {
    setFieldErrors(prev => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const setUppercaseFormField = (field: UppercaseFormField, value: string) => {
    clearFieldError(field);
    setFormData(prev => ({
      ...prev,
      [field]: normalizeUppercaseValue(value)
    }));
  };

  // Initialization Logic (+ sessionStorage draft restoration)
  useEffect(() => {
    const restoreDraftIfPresent = (): boolean => {
      try {
        const raw = sessionStorage.getItem(draftStorageKey);
        if (!raw) return false;
        const parsed = JSON.parse(raw);
        if (!parsed?.formData || !hasDraftContent(parsed.formData)) {
          return false;
        }
        setApplicantType(parsed.applicantType === 'existing' ? 'existing' : 'new');
        setStep(typeof parsed.step === 'number' && parsed.step >= 1 && parsed.step <= 5 ? parsed.step : 1);
        setFormData(prev => ({
          ...prev,
          ...parsed.formData,
          password: '',
          confirmPassword: '',
        }));
        setMode('form');
        setDraftRestored(true);
        return true;
      } catch {
        return false;
      }
    };

    const initializeForm = async () => {
      draftHydratedRef.current = false;
      if (isSeniorRole) {
        setInitLoading(true);
        setMode('form');
        setApplicantType('existing');
        setFormData(prev => ({ ...prev, oscaId: currentUser.id }));
        
        // Fetch from API for Senior role
        try {
          const data = await seniorsAPI.getById(currentUser.id as any);
          if (data && (data.id || data.oscaId)) {
            setIsMatchFound(true);
            populateFormDataFromApi(data);
          }
        } catch (error) {
          // Silent fail on API fetch
        } finally {
          setInitLoading(false);
        }
      } else if (isPublicUser) {
        if (!restoreDraftIfPresent()) {
          setMode('form');
          setApplicantType('new');
          resetFormForNewApplicant();
        }
      } else {
        // Admin / Staff: restore unsaved draft if they switched tabs mid-registration
        restoreDraftIfPresent();
      }
      draftHydratedRef.current = true;
    };
    
    initializeForm();
  }, [currentUser, draftStorageKey]);

  // Persist unsaved registration drafts to sessionStorage (never store passwords)
  useEffect(() => {
    if (!draftHydratedRef.current || isSeniorRole) return;
    try {
      if (mode === 'form' && hasDraftContent(formData)) {
        const { password: _pw, confirmPassword: _cpw, ...safeFormData } = formData;
        sessionStorage.setItem(
          draftStorageKey,
          JSON.stringify({
            applicantType,
            step,
            formData: safeFormData,
            savedAt: Date.now(),
          })
        );
      } else if (mode === 'selection') {
        sessionStorage.removeItem(draftStorageKey);
      }
    } catch {
      // Ignore quota / privacy mode storage errors
    }
  }, [mode, applicantType, step, formData, draftStorageKey, isSeniorRole]);

  // Helper to clear personal data when ID is removed/invalid in existing mode
  const clearPersonalData = () => {
    setFormData(prev => ({
      ...prev,
      lastName: '',
      firstName: '',
      middleName: '',
      extensionName: '',
      dateOfBirth: '',
      age: '',
      placeOfBirth: '',
      streetAddress: '',
      // barangay: BARANGAYS[0], // Optional: keep or reset
      contactNumber: '',
      rrn: '',
      nationalId: '',
      mothersMaidenName: '',
      communityTaxNumber: '',
      issuedOn: '',
      issuedAt: '',
      emergencyName: '',
      emergencyContact: '',
      familyMembers: []
    }));
  };

  // State for lookup loading
  const [lookupLoading, setLookupLoading] = useState(false);

  // Auto-population logic for Admin/Staff typing ID - uses database
  useEffect(() => {
    if (isSeniorRole) return; 
    if (applicantType !== 'existing') return;

    // Debounce and fetch from database when ID is complete (e.g., 4+ chars or year-format)
    const fetchSeniorByOscaId = async (oscaId: string) => {
      if (!oscaId || oscaId.length < 1) {
        setIsMatchFound(false);
        clearPersonalData();
        return;
      }

      setLookupLoading(true);
      try {
        const data = await seniorsAPI.getById(oscaId as any);
        if (data && (data.id || data.oscaId)) {
          setIsMatchFound(true);
          populateFormDataFromApi(data);
        } else {
          setIsMatchFound(false);
          clearPersonalData();
        }
      } catch (error) {
        setIsMatchFound(false);
        clearPersonalData();
      } finally {
        setLookupLoading(false);
      }
    };

    const debounceTimer = setTimeout(() => {
      fetchSeniorByOscaId(formData.oscaId);
    }, 500);

    return () => clearTimeout(debounceTimer);
  }, [formData.oscaId, applicantType, isSeniorRole]);

  // Populate form data from API response (database)
  const populateFormDataFromApi = (data: any) => {
    setFormData(prev => ({
      ...prev,
      firstName: normalizeUppercaseValue(data.firstName || data.first_name || ''),
      middleName: normalizeUppercaseValue(data.middleName || data.middle_name || ''),
      lastName: normalizeUppercaseValue(data.lastName || data.last_name || ''),
      extensionName: data.extensionName || data.extension_name || '',
      barangay: data.barangay || prev.barangay,
      dateOfBirth: data.dateOfBirth || data.date_of_birth || '',
      age: data.age?.toString() || '',
      sex: data.sex || data.gender || 'Male',
      placeOfBirth: normalizeUppercaseValue(data.placeOfBirth || data.place_of_birth || ''),
      streetAddress: normalizeUppercaseValue(data.streetAddress || data.street_address || ''),
      contactNumber: data.contactNumber || data.contact_number || '',
      pensionStatus: data.pensionStatus || data.pension_status || 'Indigent',
      rrn: normalizeUppercaseValue(data.rrn || ''),
      nationalId: normalizeUppercaseValue(data.nationalId || data.national_id || ''),
      mothersMaidenName: normalizeUppercaseValue(data.mothersMaidenName || data.mothers_maiden_name || ''),
      communityTaxNumber: normalizeUppercaseValue(data.communityTaxNumber || data.community_tax_number || ''),
      issuedOn: data.issuedOn || data.issued_on || data.communityTaxIssuedOn || '',
      issuedAt: normalizeUppercaseValue(data.issuedAt || data.issued_at || data.communityTaxIssuedAt || ''),
      emergencyName: normalizeUppercaseValue(data.emergencyName || data.emergency_name || ''),
      emergencyContact: data.emergencyContact || data.emergency_contact || '',
      familyMembers: data.familyMembers || []
    }));

    // Populate existing documents
    if (data.documents && Array.isArray(data.documents)) {
      const newUploadedFiles = { ...uploadedFiles };
      data.documents.forEach((doc: any) => {
        const type = doc.type || doc.document_type;
        if (type in newUploadedFiles) {
          newUploadedFiles[type as keyof typeof uploadedFiles] = doc.fileName || doc.file_name;
        }
      });
      setUploadedFiles(newUploadedFiles);
    }
  };

  const resetFormForNewApplicant = () => {
    setFormData({ 
      oscaId: '',
      lastName: '',
      firstName: '',
      middleName: '',
      extensionName: '',
      dateOfBirth: '',
      age: '',
      sex: 'Male',
      placeOfBirth: '',
      streetAddress: '',
      barangay: BARANGAYS[0],
      contactNumber: '',
      pensionStatus: 'Indigent',
      rrn: '',
      nationalId: '',
      mothersMaidenName: '',
      communityTaxNumber: '',
      issuedOn: '',
      issuedAt: '',
      emergencyName: '',
      emergencyContact: '',
      password: '',
      confirmPassword: '',
      familyMembers: []
    });
  };

  useEffect(() => {
    if (formData.dateOfBirth) {
      const today = new Date();
      const birthDate = new Date(formData.dateOfBirth);
      let age = today.getFullYear() - birthDate.getFullYear();
      const m = today.getMonth() - birthDate.getMonth();
      if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
        age--;
      }
      setFormData(prev => ({ ...prev, age: age >= 0 ? age.toString() : '' }));
    }
  }, [formData.dateOfBirth]);

  const handleStart = (type: ApplicantType) => {
    setApplicantType(type);
    setMode('form');
    setStep(1);
    setFieldErrors({});
    if (type === 'new') {
      resetFormForNewApplicant();
    } else {
      setFormData({
        oscaId: '', lastName: '', firstName: '', middleName: '', extensionName: '',
        dateOfBirth: '', age: '', sex: 'Male', placeOfBirth: '', streetAddress: '', barangay: BARANGAYS[0],
        contactNumber: '', rrn: '', nationalId: '', mothersMaidenName: '',
        communityTaxNumber: '', issuedOn: '', issuedAt: '',
        emergencyName: '', emergencyContact: '', pensionStatus: 'Indigent',
        password: '', confirmPassword: '',
        familyMembers: []
      });
      setIsMatchFound(false);
    }
  };

  const addFamilyMember = () => {
    if (!tempMember.name || !tempMember.relationship) {
      notify("Name and Relationship are required for family members.", "warning");
      return;
    }

    const normalizedMember = {
      ...tempMember,
      name: normalizeUppercaseValue(tempMember.name),
      education: normalizeUppercaseValue(tempMember.education),
      occupation: normalizeUppercaseValue(tempMember.occupation)
    };

    setFormData(prev => ({
      ...prev,
      familyMembers: [...prev.familyMembers, normalizedMember]
    }));
    setTempMember({ name: '', relationship: '', age: '', civilStatus: '', education: '', occupation: '', income: '' });
  };

  const removeFamilyMember = (index: number) => {
    setFormData(prev => ({
      ...prev,
      familyMembers: prev.familyMembers.filter((_, i) => i !== index)
    }));
  };

  const handleFileChange = (key: string, e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setActualFiles(prev => ({ ...prev, [key]: file }));
      setUploadedFiles(prev => ({ ...prev, [key]: file.name }));
      notify(`${key === 'idPicture' ? 'Photo' : 'Document'} uploaded successfully.`, "success");
    }
  };

  const validateStep = (
    currentStep: number
  ): { messages: string[]; items: ValidationFieldError[]; fieldMap: Record<string, string> } => {
    const newErrors: string[] = [];
    const items: ValidationFieldError[] = [];
    const fieldMap: Record<string, string> = {};

    const addFieldError = (key: string, fieldId: string, label: string, message: string) => {
      newErrors.push(message);
      if (!fieldMap[key]) {
        fieldMap[key] = message;
        items.push({ fieldId, label, message });
      }
    };

    if (currentStep === 1) {
      if (applicantType === 'existing' && !formData.oscaId.trim()) {
        addFieldError('oscaId', 'staff-reg-osca-id', 'OSCA ID', 'OSCA ID is required');
      }
      if (!formData.lastName.trim()) {
        addFieldError('lastName', 'staff-reg-last-name', 'Last Name', 'Last Name is required');
      }
      if (!formData.firstName.trim()) {
        addFieldError('firstName', 'staff-reg-first-name', 'First Name', 'First Name is required');
      }
      if (!formData.dateOfBirth) {
        addFieldError('dateOfBirth', 'staff-reg-dob', 'Date of Birth', 'Date of Birth is required');
      } else {
        const birthDate = new Date(formData.dateOfBirth);
        const today = new Date();
        let computedAge = today.getFullYear() - birthDate.getFullYear();
        const monthDiff = today.getMonth() - birthDate.getMonth();
        if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) computedAge--;
        if (computedAge < 60) {
          addFieldError(
            'dateOfBirth',
            'staff-reg-dob',
            'Date of Birth',
            'Applicant must be at least 60 years old to register'
          );
        }
      }
    } else if (currentStep === 2) {
      if (!formData.streetAddress.trim()) {
        addFieldError('streetAddress', 'staff-reg-street', 'Street Address', 'Street Address is required');
      }
      if (!formData.contactNumber.trim()) {
        addFieldError('contactNumber', 'staff-reg-contact', 'Phone Number', 'Phone Number is required');
      } else if (formData.contactNumber.replace(/\D/g, '').length !== 11) {
        addFieldError(
          'contactNumber',
          'staff-reg-contact',
          'Phone Number',
          'Contact Number must be exactly 11 digits'
        );
      }
    } else if (currentStep === 3) {
      // Step 3 (Family) - No mandatory validation, user can proceed if living alone.
    } else if (currentStep === 4) {
      // Step 4 (Docs) - RRN and National ID are now optional
      // Password validation for new applicants
      if (applicantType === 'new') {
        if (!formData.password.trim()) {
          addFieldError('password', 'staff-reg-password', 'Password', 'Password is required');
        } else {
          if (formData.password.length < 8) {
            addFieldError('password', 'staff-reg-password', 'Password', 'Password must be at least 8 characters');
          }
          if (!/[0-9]/.test(formData.password)) {
            addFieldError('password', 'staff-reg-password', 'Password', 'Password must contain at least one number');
          }
          if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(formData.password)) {
            addFieldError(
              'password',
              'staff-reg-password',
              'Password',
              'Password must contain at least one special character'
            );
          }
        }
        if (!formData.confirmPassword.trim()) {
          addFieldError(
            'confirmPassword',
            'staff-reg-confirm-password',
            'Confirm Password',
            'Please confirm your password'
          );
        } else if (formData.password !== formData.confirmPassword) {
          addFieldError('confirmPassword', 'staff-reg-confirm-password', 'Confirm Password', 'Passwords do not match');
        }
      }
    }
    setFieldErrors(fieldMap);
    return { messages: newErrors, items, fieldMap };
  };

  const handleNextStep = (e?: React.MouseEvent) => {
    if (e) e.preventDefault(); 
    const { messages, items } = validateStep(step);
    if (messages.length === 0) {
      setStep(prev => Math.min(prev + 1, 5));
      setFieldErrors({});
      window.scrollTo(0, 0);
    } else {
      emitValidationToast(items);
    }
  };

  const handleBack = (e?: React.MouseEvent) => {
    if (e) e.preventDefault();
    if (step === 1 && onCancel && isPublicUser) {
      onCancel();
    } else {
      setStep(prev => Math.max(prev - 1, 1));
      setFieldErrors({});
      window.scrollTo(0, 0);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setIsConfirmOpen(true);
  };

  const handleConfirmSubmit = async () => {
    setIsConfirmOpen(false);
    setLoading(true);

    try {
      // Filter out null files
      const filesToUpload: { [key: string]: File } = {};
      Object.entries(actualFiles).forEach(([key, val]) => {
        if (val instanceof File) {
          filesToUpload[key] = val;
        }
      });

      if (isPublicUser) {
        // Public registration — uses Axios instance in authAPI
        await authAPI.register(formData, filesToUpload);
      } else {
        // Staff/Admin or Senior Update
        if (applicantType === 'existing' && isMatchFound) {
          // Existing member update → goes through approval flow, no duplicate created
          await requestsAPI.submitUpdate(formData, filesToUpload);
        } else {
          // New member registration
          await seniorsAPI.create(formData, filesToUpload);
        }
      }

      clearCurrentDraft();

      const msg = isPublicUser 
        ? 'Application submitted! Your OSCA ID will be assigned upon approval.'
        : 'Application successfully processed!';
      notify(msg, "success");

      if (postDeleteRedirect && setView) {
        setPostDeleteRedirect(false);
        setView(ViewType.APPROVAL);
      } else {
        onSuccess();
      }
    } catch (error: any) {
      console.error(error);
      if (error?.status === 409 && (error?.data?.duplicate || error?.data?.existing)) {
        setDuplicateData(error.data);
        setIsDuplicateOpen(true);
        return;
      }
      const serverMsg: string = error?.message || '';
      if (/at least 60/i.test(serverMsg)) {
        notify('Cannot register: applicant age is below 60. Please check the date of birth.', 'error');
      } else {
        notify('Failed to submit application. Please try again.', 'error');
      }
    } finally {
      setLoading(false);
    }
  };

  // Helper to create FormData for multipart upload
  const createFormData = (data: any, files: { [key: string]: File }) => {
    const fd = new FormData();
    Object.entries(data).forEach(([key, value]) => {
      // Skip confirmPassword - not needed on backend
      if (key === 'confirmPassword') return;
      
      if (value !== null && value !== undefined && value !== '') {
        if (typeof value === 'object') {
          fd.append(key, JSON.stringify(value));
        } else {
          fd.append(key, String(value));
        }
      }
    });
    Object.entries(files).forEach(([key, file]) => {
      fd.append(key, file);
    });
    return fd;
  };

  // ... (ProgressStep, ReviewField, FileUploadField components remain same, omitting for brevity as they are unchanged)
  const ProgressStep = ({ num, title, icon: Icon, isActive, isCompleted }: any) => (
    <div
      className={`relative flex h-12 min-w-[112px] flex-1 items-center gap-2 px-3 transition-[background-color,color,box-shadow] duration-200 first:rounded-l-full last:rounded-r-full ${
        isActive
          ? 'z-10 bg-systemBlue text-white shadow-lg shadow-blue-200'
          : isCompleted
            ? 'bg-emerald-50 text-emerald-700'
            : 'bg-slate-50 text-slate-500'
      }`}
      style={{ clipPath: num === 1
        ? 'polygon(0 0, calc(100% - 16px) 0, 100% 50%, calc(100% - 16px) 100%, 0 100%)'
        : 'polygon(0 0, calc(100% - 16px) 0, 100% 50%, calc(100% - 16px) 100%, 0 100%, 16px 50%)' }}
    >
      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-black ${
        isActive ? 'bg-[#ffffff]/15 text-white' : isCompleted ? 'bg-emerald-100 text-emerald-700' : 'bg-surface text-slate-400'
      }`}>
        {isCompleted ? <CheckCircle size={17} /> : num}
      </span>
      <Icon size={19} strokeWidth={2.2} className="hidden shrink-0 sm:block" />
      <span className="whitespace-nowrap text-[10px] font-black uppercase tracking-wider">{title}</span>
    </div>
  );

  const ReviewField = ({ label, value, fullWidth = false, highlight = false }: { label: string, value: string, fullWidth?: boolean, highlight?: boolean }) => (
    <div className={`${fullWidth ? 'col-span-2 md:col-span-4' : 'col-span-1'} space-y-1`}>
      <p className="text-[10px] font-black text-slate-400 uppercase tracking-wider">{label}</p>
      <div className={`pb-2 border-b ${highlight ? 'border-blue-200 bg-blue-50/50 px-2 rounded-t-lg mt-1' : 'border-slate-100'}`}>
        <p className={`text-sm font-bold break-words ${highlight ? 'text-blue-900' : 'text-slate-800'}`}>
          {value || <span className="text-slate-300 italic text-xs">Not provided</span>}
        </p>
      </div>
    </div>
  );
  
  const FileUploadField = ({ label, id, accept, value, onChange }: any) => (
    <div className="relative group">
      <label htmlFor={id} className="block w-full cursor-pointer">
        <div className={`h-16 rounded-xl border border-dashed transition-colors duration-200 flex flex-col items-center justify-center p-4 text-center
          ${value ? 'border-emerald-300 bg-emerald-50' : 'border-slate-200 bg-slate-50 hover:border-blue-300 hover:bg-blue-50'}`}>
          {value ? (
             <FileIcon className="text-emerald-500 mb-1" size={18} />
          ) : (
             <UploadCloud className="text-slate-300 group-hover:text-blue-400 mb-1" size={18} />
          )}
          <span className={`text-xs font-semibold ${value ? 'text-emerald-700' : 'text-slate-400 group-hover:text-blue-500'}`}>
             {label}
          </span>
          {value && <span className="text-[9px] text-emerald-600 mt-1 truncate w-full px-2">{value}</span>}
        </div>
        <input 
          type="file" 
          id={id} 
          className="hidden" 
          accept={accept}
          onChange={onChange}
        />
      </label>
    </div>
  );

  const getApplicantInitials = (name?: string) => {
    const parts = (name || '').trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'S';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  };

  if (mode === 'selection') {
    return (
      <div className="w-full space-y-5 animate-in fade-in duration-300 pb-12">

        {/* Primary Registration Actions */}
        <section aria-label="Registration options" className="grid grid-cols-1 lg:grid-cols-2 gap-4 stagger-sequence">
          <button
            type="button"
            onClick={() => handleStart('new')}
            className="motion-lift group relative overflow-hidden bg-surface p-6 sm:p-7 min-h-[204px] rounded-2xl border border-systemBlue/25 hover:border-systemBlue/60 transition-[border-color,background-color] duration-base ease-out text-left flex flex-col justify-between"
          >
            {/* Subtle directional ambient tint */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 opacity-85 group-hover:opacity-100 transition-opacity duration-base"
              style={{
                backgroundImage:
                  'radial-gradient(ellipse 72% 85% at 100% 0%, rgb(var(--c-systemBlue-bg) / 0.14), transparent 68%)',
              }}
            />

            {/* Minimal OSCA ID card visual */}
            <div
              aria-hidden="true"
              className="hidden sm:flex pointer-events-none absolute right-6 top-1/2 -translate-y-1/2 items-center justify-center"
            >
              <div className="relative w-[144px] h-[94px]">
                <div className="absolute inset-0 translate-x-1.5 translate-y-1.5 rotate-3 rounded-xl border border-systemBlue/15 bg-systemBlue/5 transition-transform duration-base ease-out group-hover:translate-x-2 group-hover:translate-y-2 group-hover:rotate-6" />
                <div className="relative w-full h-full rounded-xl bg-canvas/90 dark:bg-surface-elevated border border-line p-3 flex flex-col justify-between shadow-sm transition-transform duration-base ease-out group-hover:-translate-y-1 group-hover:-rotate-1">
                  <div className="flex items-center justify-between">
                    <span className="h-1.5 w-12 rounded-full bg-systemBlue/65" />
                    <span className="w-5 h-5 rounded-full bg-systemBlue text-white flex items-center justify-center">
                      <Plus size={11} strokeWidth={3} />
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-lg bg-systemBlue/10 border border-systemBlue/20 shrink-0" />
                    <div className="space-y-1.5 flex-1">
                      <div className="h-1.5 w-full rounded-full bg-slate-300/80 dark:bg-slate-600/80" />
                      <div className="h-1.5 w-2/3 rounded-full bg-slate-200/80 dark:bg-slate-700/70" />
                    </div>
                  </div>
                  <div className="h-1 w-full rounded-full bg-slate-200/70 dark:bg-slate-700/50" />
                </div>
              </div>
            </div>

            <div className="relative z-10 flex flex-col justify-between flex-1 sm:max-w-[calc(100%-164px)] gap-5">
              <div className="space-y-3.5">
                <div className="w-11 h-11 rounded-xl bg-systemBlue/10 text-primary border border-systemBlue/25 flex items-center justify-center shrink-0">
                  <UserPlus size={20} strokeWidth={2.2} />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-fg tracking-tight">
                    New Applicant
                  </h2>
                  <p className="text-[13px] text-muted mt-1 leading-relaxed">
                    Register a senior citizen applying for their first official OSCA ID.
                  </p>
                </div>
              </div>

              <span className="inline-flex items-center gap-2 self-start h-9 px-4 rounded-full bg-systemBlue group-hover:bg-primary-hover text-white text-[13px] font-semibold transition-colors">
                Start Registration
                <ArrowRight size={14} className="group-hover:translate-x-0.5 transition-transform" />
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => handleStart('existing')}
            className="motion-lift group relative overflow-hidden bg-surface p-6 sm:p-7 min-h-[204px] rounded-2xl border border-line hover:border-emerald-500/55 transition-[border-color,background-color] duration-base ease-out text-left flex flex-col justify-between"
          >
            {/* Subtle directional ambient tint */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 opacity-80 group-hover:opacity-100 transition-opacity duration-base"
              style={{
                backgroundImage:
                  'radial-gradient(ellipse 72% 85% at 100% 0%, rgb(var(--c-emerald-500-bg) / 0.12), transparent 68%)',
              }}
            />

            {/* Minimal verified record visual */}
            <div
              aria-hidden="true"
              className="hidden sm:flex pointer-events-none absolute right-6 top-1/2 -translate-y-1/2 items-center justify-center"
            >
              <div className="relative w-[144px] h-[94px]">
                <div className="absolute inset-0 translate-x-1.5 translate-y-1.5 -rotate-3 rounded-xl border border-emerald-500/15 bg-emerald-500/5 transition-transform duration-base ease-out group-hover:translate-x-2 group-hover:translate-y-2 group-hover:-rotate-6" />
                <div className="relative w-full h-full rounded-xl bg-canvas/90 dark:bg-surface-elevated border border-line p-3 flex flex-col justify-between shadow-sm transition-transform duration-base ease-out group-hover:-translate-y-1 group-hover:rotate-1">
                  <div className="flex items-center justify-between">
                    <span className="h-1.5 w-12 rounded-full bg-emerald-500/65" />
                    <span className="w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center">
                      <Check size={11} strokeWidth={3} />
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-lg bg-emerald-500/10 border border-emerald-500/20 shrink-0" />
                    <div className="space-y-1.5 flex-1">
                      <div className="h-1.5 w-full rounded-full bg-slate-300/80 dark:bg-slate-600/80" />
                      <div className="h-1.5 w-3/4 rounded-full bg-slate-200/80 dark:bg-slate-700/70" />
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="h-1.5 w-10 rounded-full bg-emerald-500/35" />
                    <span className="h-1.5 w-6 rounded-full bg-slate-200/80 dark:bg-slate-700/60" />
                  </div>
                </div>
              </div>
            </div>

            <div className="relative z-10 flex flex-col justify-between flex-1 sm:max-w-[calc(100%-164px)] gap-5">
              <div className="space-y-3.5">
                <div className="w-11 h-11 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25 flex items-center justify-center shrink-0">
                  <UserCheck size={20} strokeWidth={2.2} />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-fg tracking-tight">
                    Existing Applicant
                  </h2>
                  <p className="text-[13px] text-muted mt-1 leading-relaxed">
                    Update records or issue a replacement ID for an existing member.
                  </p>
                </div>
              </div>

              <span className="inline-flex items-center gap-2 self-start h-9 px-4 rounded-full bg-emerald-500/10 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 group-hover:bg-emerald-600 group-hover:text-white group-hover:border-emerald-600 text-[13px] font-semibold transition-colors">
                Update Record
                <ArrowRight size={14} className="group-hover:translate-x-0.5 transition-transform" />
              </span>
            </div>
          </button>
        </section>

        {/* Recent Registrations */}
        {!isPublicUser && (
          <section aria-labelledby="recent-registrations-title" className="bg-surface rounded-2xl border border-line overflow-hidden">
            <div className="px-5 py-3.5 border-b border-line/70 flex items-center justify-between gap-3">
              <div className="flex items-baseline gap-2">
                <h2 id="recent-registrations-title" className="text-[14px] font-semibold text-fg tracking-tight">
                  Recent Registrations
                </h2>
                {!loadingRecent && recentSeniors.length > 0 && (
                  <span className="text-xs font-medium text-muted tabular-nums">
                    {recentSeniors.length}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={fetchRecentSeniors}
                aria-label="Refresh recent registrations"
                title="Refresh list"
                className="w-8 h-8 rounded-full flex items-center justify-center text-muted hover:text-fg hover:bg-slate-100/80 dark:hover:bg-surface-elevated transition-colors"
              >
                <RefreshCw size={14.5} className={loadingRecent ? 'animate-spin' : ''} />
              </button>
            </div>

            <div className="overflow-x-auto overflow-y-hidden no-scrollbar">
              <TransitionWrapper
                isLoading={loadingRecent}
                animateContent={false}
                subtleRise
                skeleton={
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-slate-50/40 dark:bg-canvas/30 border-b border-line/70">
                      <tr>
                        <th className="px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-muted w-2/5">Applicant</th>
                        <th className="px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">Barangay</th>
                        <th className="px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-muted text-center">Status</th>
                        <th className="px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-muted text-right">Date Created</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line/60">
                      {[...Array(5)].map((_, i) => (
                        <tr key={`recent-skel-${i}`}>
                          <td className="px-5 py-3">
                            <div className="flex items-center gap-3">
                              <Skeleton.Circle className="w-8 h-8 shrink-0" />
                              <Skeleton.Text className="w-36 h-3.5" />
                            </div>
                          </td>
                          <td className="px-5 py-3">
                            <Skeleton.Text className="w-24 h-3" />
                          </td>
                          <td className="px-5 py-3">
                            <div className="flex justify-center">
                              <Skeleton.Rect className="w-16 h-5 rounded-full" />
                            </div>
                          </td>
                          <td className="px-5 py-3">
                            <div className="flex justify-end">
                              <Skeleton.Text className="w-20 h-3" />
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                }
              >
                <table className="w-full text-left border-collapse">
                  <thead className="bg-slate-50/40 dark:bg-canvas/30 border-b border-line/70">
                    <tr>
                      <th className="px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-muted w-2/5">Applicant</th>
                      <th className="px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">Barangay</th>
                      <th className="px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-muted text-center">Status</th>
                      <th className="px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-muted text-right">Date Created</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line/60 stagger-sequence">
                    {recentSeniors.length > 0 ? (
                      recentSeniors.map((senior) => {
                        const initials = getApplicantInitials(senior.name);
                        const isActive = senior.status === 'Active';
                        const isPending = senior.status === 'Pending';
                        return (
                          <tr key={senior.id} className="group hover:bg-slate-50/70 dark:hover:bg-surface-elevated/40 transition-colors">
                            <td className="px-5 py-3">
                              <div className="flex items-center gap-3 min-w-0">
                                <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-surface-elevated text-muted flex items-center justify-center text-[11px] font-semibold border border-line/80 overflow-hidden shrink-0">
                                  {senior.idPhoto ? (
                                    <ProfilePhoto
                                      src={senior.idPhoto}
                                      name={senior.name}
                                      fallback={<span aria-hidden="true">{initials}</span>}
                                    />
                                  ) : (
                                    <span aria-hidden="true">{initials}</span>
                                  )}
                                </div>
                                <span className="text-[13px] font-semibold text-fg group-hover:text-primary transition-colors truncate">
                                  {senior.name}
                                </span>
                              </div>
                            </td>
                            <td className="px-5 py-3 text-xs font-medium text-muted whitespace-nowrap">
                              Brgy. {senior.barangay}
                            </td>
                            <td className="px-5 py-3 text-center">
                              <span
                                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${
                                  isActive
                                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                                    : isPending
                                    ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
                                    : 'bg-slate-100 dark:bg-surface-elevated text-muted border-line'
                                }`}
                              >
                                <span
                                  aria-hidden="true"
                                  className={`w-1.5 h-1.5 rounded-full ${
                                    isActive ? 'bg-emerald-500' : isPending ? 'bg-amber-500' : 'bg-slate-400'
                                  }`}
                                />
                                {senior.status}
                              </span>
                            </td>
                            <td className="px-5 py-3 text-right text-xs font-medium text-muted tabular-nums whitespace-nowrap">
                              {senior.joinedDate}
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={4} className="px-5 py-12 text-center">
                          <div className="flex flex-col items-center justify-center gap-1.5">
                            <Inbox size={26} className="text-slate-300 dark:text-slate-600" strokeWidth={1.6} />
                            <p className="text-sm font-medium text-fg mt-1">No recent registrations.</p>
                            <p className="text-xs text-muted">New entries will appear here automatically.</p>
                          </div>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </TransitionWrapper>
            </div>
          </section>
        )}
      </div>
    );
  }

  return (
    <TransitionWrapper isLoading={initLoading} skeleton={<FormSkeleton />} animateContent={false}>
      {!initLoading && (
        <div className="w-full space-y-6">
          {draftRestored && (
            <div className="mx-auto flex w-[min(980px,94vw)] max-w-full flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-2.5 text-amber-900 shadow-sm">
              <div className="flex items-center gap-2 text-xs font-semibold">
                <Clock size={14} className="text-amber-600 shrink-0" />
                <span>Unsaved draft restored from this browser tab. Passwords and file attachments must be re-entered.</span>
              </div>
              <button
                type="button"
                onClick={handleDiscardDraft}
                className="text-xs font-bold text-amber-800 underline underline-offset-2 hover:text-amber-950"
              >
                Discard draft
              </button>
            </div>
          )}
          {/* Compact Header */}
      <div className={`${isSeniorRole ? '' : 'form-header-enter '}mx-auto flex w-[min(980px,94vw)] max-w-full flex-col gap-3 px-0 py-2 md:flex-row md:items-center md:gap-6 md:px-2`}>
        <div className="flex items-center gap-3">
          {!isPublicUser && !isSeniorRole && (
            <button onClick={() => setMode('selection')} className="flex h-9 w-9 items-center justify-center rounded-full text-slate-400 hover:bg-white hover:text-slate-700 transition-colors">
              <ArrowLeft size={18} />
            </button>
          )}
          <div>
            <h2 className="text-xl font-black text-slate-900 tracking-tight leading-tight">
              {isSeniorRole ? 'Update Profile' : (applicantType === 'new' ? 'New Registration' : 'Update Record')}
            </h2>
            <p className="mt-1 text-slate-400 font-bold text-[10px] uppercase tracking-[0.16em]">
              {step === 5 ? 'Review & Finalize' : `Step ${step} of 5: ${step === 1 ? 'Identity' : step === 2 ? 'Location' : step === 3 ? 'Family' : 'Documents'}`}
            </p>
          </div>
        </div>
        
        <div className={`${isSeniorRole ? '' : 'form-step-rail '}flex min-w-0 flex-1 items-center overflow-x-auto rounded-full border border-slate-200 bg-white p-1 shadow-sm`}>
          <ProgressStep num={1} title="IDENTITY" icon={User} isActive={step === 1} isCompleted={step > 1} />
          <ProgressStep num={2} title="LOCATION" icon={MapPin} isActive={step === 2} isCompleted={step > 2} />
          <ProgressStep num={3} title="FAMILY" icon={Users} isActive={step === 3} isCompleted={step > 3} />
          <ProgressStep num={4} title="DOCS" icon={FileText} isActive={step === 4} isCompleted={step > 4} />
          <ProgressStep num={5} title="REVIEW" icon={CheckCircle} isActive={step === 5} isCompleted={false} />
        </div>
      </div>

      <form onSubmit={handleSubmit} className="w-full" onTouchStart={handleTouchStart} onTouchMove={handleTouchMove}>
        <div style={getTrackStyle()}>
          
          {/* STEP 1: IDENTITY */}
          <div style={getCardStyle(1)} className="p-6 md:p-8 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden"><div className="space-y-6">
              <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-5">
                <div className="flex items-center gap-3 text-blue-900">
                  <User size={18} />
                  <h3 className="text-xl md:text-2xl font-black tracking-tight">Personal Information</h3>
                </div>
                {(isMatchFound || isSeniorRole) && (
                  <div className="flex shrink-0 items-center gap-2 bg-emerald-50 text-emerald-700 px-3 py-2 rounded-full border border-emerald-100 animate-in zoom-in-95">
                    <SearchCheck size={16} />
                    <span className="text-[10px] font-black uppercase tracking-widest">{isSeniorRole ? 'Linked' : 'Match Found'}</span>
                  </div>
                )}
              </div>
              
              {/* Fields ... (Rest of Step 1 form structure) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {(applicantType === 'existing' || isSeniorRole) ? (
                <div className={`p-4 rounded-xl border relative ${fieldErrors.oscaId ? 'bg-rose-50/40 border-rose-500 ring-2 ring-rose-100' : 'bg-slate-50 border-slate-200'}`}>
                  <label htmlFor="staff-reg-osca-id" className="text-xs font-semibold text-slate-600 mb-1.5 block">OSCA ID Number</label>
                  <div className="flex items-center gap-3">
                    <input
                      id="staff-reg-osca-id"
                      type="text"
                      readOnly={isSeniorRole}
                      disabled={isSeniorRole}
                      aria-invalid={Boolean(fieldErrors.oscaId)}
                      aria-describedby={fieldErrors.oscaId ? 'staff-reg-osca-id-error' : undefined}
                      className={`w-full text-2xl font-bold tracking-widest bg-transparent border-none outline-none ${isSeniorRole ? 'text-blue-900 opacity-60' : 'text-emerald-700'}`}
                      value={formData.oscaId}
                      onChange={e => setUppercaseFormField('oscaId', e.target.value)}
                    />
                    {lookupLoading && (
                      <div className="w-6 h-6 border-2 border-blue-200 rounded-full border-t-blue-600 animate-spin"></div>
                    )}
                  </div>
                  {fieldErrors.oscaId ? (
                    <p id="staff-reg-osca-id-error" className="text-xs font-semibold text-rose-700 dark:text-rose-400 flex items-center gap-1 mt-2">
                      <AlertCircle size={13} className="shrink-0" aria-hidden="true" />
                      <span>{fieldErrors.oscaId}</span>
                    </p>
                  ) : (
                    <p className="text-xs text-slate-400 font-bold mt-2">{isSeniorRole ? 'ID locked to your profile.' : 'Enter the OSCA ID to look up an existing member.'}</p>
                  )}
                </div>
                ) : (
                <div className="p-4 bg-blue-50 rounded-xl border border-blue-200 relative">
                  <label className="text-[10px] font-black uppercase tracking-widest text-blue-400 mb-2 block">OSCA ID Number</label>
                  <p className="text-lg font-black text-blue-900 mt-1">Assigned upon approval</p>
                  <p className="text-xs text-blue-400 font-bold mt-2">The admin will assign an OSCA ID when this application is approved.</p>
                </div>
                )}
                
                <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 relative">
                  <label className="text-xs font-semibold text-slate-600 mb-1.5 flex items-center gap-2">
                    <Wallet size={12} /> Pension Category
                  </label>
                  <select 
                    className="w-full text-base font-semibold bg-transparent border-none outline-none text-slate-800 cursor-pointer mt-1"
                    value={formData.pensionStatus}
                    onChange={e => setFormData({...formData, pensionStatus: e.target.value})}
                  >
                    <option value="None">None</option>
                    <option value="Indigent">Indigent</option>
                    <option value="Pensioner">Pensioner</option>
                    <option value="National Social Pensioner">National Social Pensioner</option>
                    <option value="Local Social Pensioner">Local Social Pensioner</option>
                  </select>
                  <p className="text-xs text-slate-400 font-bold mt-3">
                    All categories must provide Family Composition data.
                  </p>
                </div>
              </div>
              
              {/* Name Section */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                <div className="space-y-1 md:col-span-4">
                  <label htmlFor="staff-reg-last-name" className="text-[10px] font-bold text-slate-500 uppercase tracking-widest pl-1">Last Name *</label>
                  <input
                    id="staff-reg-last-name"
                    type="text"
                    aria-invalid={Boolean(fieldErrors.lastName)}
                    aria-describedby={fieldErrors.lastName ? 'staff-reg-last-name-error' : undefined}
                    className={`w-full px-3 py-2.5 rounded-lg text-sm border transition-[border-color,background-color,box-shadow] duration-150 font-semibold text-slate-900 outline-none focus:bg-white focus:ring-2 ${fieldErrors.lastName ? 'bg-rose-50/40 border-rose-500 hover:border-rose-600 focus:border-rose-600 focus:ring-rose-100' : 'bg-slate-50 border-slate-200 hover:bg-slate-100 hover:border-slate-300 focus:border-blue-500 focus:ring-blue-100'}`}
                    value={formData.lastName}
                    onChange={e => setUppercaseFormField('lastName', filterLettersAndHyphen(e.target.value))}
                  />
                  {fieldErrors.lastName && (
                    <p id="staff-reg-last-name-error" className="text-xs font-semibold text-rose-700 dark:text-rose-400 flex items-center gap-1 pt-0.5 pl-1">
                      <AlertCircle size={13} className="shrink-0" aria-hidden="true" />
                      <span>{fieldErrors.lastName}</span>
                    </p>
                  )}
                </div>
                <div className="space-y-1 md:col-span-4">
                  <label htmlFor="staff-reg-first-name" className="text-[10px] font-bold text-slate-500 uppercase tracking-widest pl-1">First Name *</label>
                  <input
                    id="staff-reg-first-name"
                    type="text"
                    aria-invalid={Boolean(fieldErrors.firstName)}
                    aria-describedby={fieldErrors.firstName ? 'staff-reg-first-name-error' : undefined}
                    className={`w-full px-3 py-2.5 rounded-lg text-sm border transition-[border-color,background-color,box-shadow] duration-150 font-semibold text-slate-900 outline-none focus:bg-white focus:ring-2 ${fieldErrors.firstName ? 'bg-rose-50/40 border-rose-500 hover:border-rose-600 focus:border-rose-600 focus:ring-rose-100' : 'bg-slate-50 border-slate-200 hover:bg-slate-100 hover:border-slate-300 focus:border-blue-500 focus:ring-blue-100'}`}
                    value={formData.firstName}
                    onChange={e => setUppercaseFormField('firstName', filterLettersAndHyphen(e.target.value))}
                  />
                  {fieldErrors.firstName && (
                    <p id="staff-reg-first-name-error" className="text-xs font-semibold text-rose-700 dark:text-rose-400 flex items-center gap-1 pt-0.5 pl-1">
                      <AlertCircle size={13} className="shrink-0" aria-hidden="true" />
                      <span>{fieldErrors.firstName}</span>
                    </p>
                  )}
                </div>
                <div className="space-y-1 md:col-span-3">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest pl-1">Middle Name</label>
                  <input type="text" className="w-full px-3 py-2.5 rounded-lg text-sm bg-slate-50 border border-slate-200 hover:bg-slate-100 hover:border-slate-300 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-[border-color,background-color] duration-150 font-semibold text-slate-900 outline-none"
                    value={formData.middleName} onChange={e => setUppercaseFormField('middleName', filterLettersAndHyphen(e.target.value))} />
                </div>
                <div className="space-y-1 md:col-span-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest pl-1">Ext</label>
                  <select
                    className="w-full px-3 py-2.5 rounded-lg text-sm bg-slate-50 border border-slate-200 hover:bg-slate-100 hover:border-slate-300 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-[border-color,background-color] duration-150 font-semibold text-slate-900 outline-none cursor-pointer"
                    value={formData.extensionName}
                    onChange={e => setFormData({...formData, extensionName: e.target.value})}
                  >
                    <option value="">-</option>
                    <option value="Jr.">Jr.</option>
                    <option value="Sr.">Sr.</option>
                    <option value="III">III</option>
                    <option value="IV">IV</option>
                    <option value="V">V</option>
                  </select>
                </div>
              </div>

              {/* Demographics Section */}
              <div className="pt-5 border-t border-slate-100 mt-6">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div className="space-y-1">
                    <label htmlFor="staff-reg-dob" className="text-[10px] font-bold text-slate-500 uppercase tracking-widest pl-1">Birth Date *</label>
                    <input
                      id="staff-reg-dob"
                      type="date"
                      aria-invalid={Boolean(fieldErrors.dateOfBirth)}
                      aria-describedby={fieldErrors.dateOfBirth ? 'staff-reg-dob-error' : undefined}
                      className={`w-full px-3 py-2.5 rounded-lg text-sm border transition-[border-color,background-color,box-shadow] duration-150 font-semibold text-slate-900 outline-none focus:bg-white focus:ring-2 ${fieldErrors.dateOfBirth ? 'bg-rose-50/40 border-rose-500 hover:border-rose-600 focus:border-rose-600 focus:ring-rose-100' : 'bg-slate-50 border-slate-200 hover:bg-slate-100 hover:border-slate-300 focus:border-blue-500 focus:ring-blue-100'}`}
                      value={formData.dateOfBirth}
                      onChange={e => {
                        clearFieldError('dateOfBirth');
                        setFormData({...formData, dateOfBirth: e.target.value});
                      }}
                    />
                    {fieldErrors.dateOfBirth && (
                      <p id="staff-reg-dob-error" className="text-xs font-semibold text-rose-700 dark:text-rose-400 flex items-center gap-1 pt-0.5 pl-1">
                        <AlertCircle size={13} className="shrink-0" aria-hidden="true" />
                        <span>{fieldErrors.dateOfBirth}</span>
                      </p>
                    )}
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest pl-1">Age</label>
                    <input type="text" readOnly className="w-full px-3 py-2.5 rounded-lg text-sm bg-slate-100 border border-slate-200 font-bold text-slate-400 cursor-not-allowed outline-none" value={formData.age} />
                  </div>
                  <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest pl-1">Sex *</label>
                      <select className="w-full px-3 py-2.5 rounded-lg text-sm bg-slate-50 border border-slate-200 hover:bg-slate-100 hover:border-slate-300 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-[border-color,background-color] duration-150 font-semibold text-slate-900 outline-none cursor-pointer"
                          value={formData.sex} onChange={e => setFormData({...formData, sex: e.target.value})}>
                          <option value="Male">Male</option>
                          <option value="Female">Female</option>
                      </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest pl-1">Place of Birth</label>
                    <input type="text" className="w-full px-3 py-2.5 rounded-lg text-sm bg-slate-50 border border-slate-200 hover:bg-slate-100 hover:border-slate-300 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-[border-color,background-color] duration-150 font-semibold text-slate-900 outline-none"
                      value={formData.placeOfBirth} onChange={e => setUppercaseFormField('placeOfBirth', filterLettersAndLocation(e.target.value))} />
                  </div>
                </div>
              </div>
            </div></div>

          {/* STEP 2: LOCATION */}
          <div style={getCardStyle(2)} className="p-6 bg-white rounded-xl border border-slate-200 overflow-hidden"><div className="space-y-8">
              <div className="flex items-center gap-3 text-blue-900 mb-6">
                <MapPin size={18} />
                <h3 className="text-xl font-black">Address & Contact</h3>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                <div className="space-y-1 md:col-span-8">
                  <label htmlFor="staff-reg-street" className="text-[10px] font-bold text-slate-500 uppercase tracking-widest pl-1">Street Address *</label>
                  <input
                    id="staff-reg-street"
                    type="text"
                    placeholder="House No., Street Name"
                    aria-invalid={Boolean(fieldErrors.streetAddress)}
                    aria-describedby={fieldErrors.streetAddress ? 'staff-reg-street-error' : undefined}
                    className={`w-full px-3 py-2.5 rounded-lg text-sm border transition-[border-color,background-color,box-shadow] duration-150 font-semibold text-slate-900 outline-none focus:bg-white focus:ring-2 ${fieldErrors.streetAddress ? 'bg-rose-50/40 border-rose-500 hover:border-rose-600 focus:border-rose-600 focus:ring-rose-100' : 'bg-slate-50 border-slate-200 hover:bg-slate-100 hover:border-slate-300 focus:border-blue-500 focus:ring-blue-100'}`}
                    value={formData.streetAddress}
                    onChange={e => setUppercaseFormField('streetAddress', e.target.value)}
                  />
                  {fieldErrors.streetAddress && (
                    <p id="staff-reg-street-error" className="text-xs font-semibold text-rose-700 dark:text-rose-400 flex items-center gap-1 pt-0.5 pl-1">
                      <AlertCircle size={13} className="shrink-0" aria-hidden="true" />
                      <span>{fieldErrors.streetAddress}</span>
                    </p>
                  )}
                </div>
                <div className="space-y-1 md:col-span-4">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest pl-1">Barangay</label>
                  <select className="w-full px-3 py-2.5 rounded-lg text-sm bg-slate-50 border border-slate-200 hover:bg-slate-100 hover:border-slate-300 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-[border-color,background-color] duration-150 font-semibold text-slate-900 outline-none cursor-pointer"
                    value={formData.barangay} onChange={e => setFormData({...formData, barangay: e.target.value})}>
                    {BARANGAYS.map(brgy => <option key={brgy} value={brgy}>{brgy}</option>)}
                  </select>
                </div>
              </div>
              
              <div className="pt-5 border-t border-slate-100 mt-6">
                <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3">Contact Information</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label htmlFor="staff-reg-contact" className="text-[10px] font-bold text-slate-500 uppercase tracking-widest pl-1">Phone Number *</label>
                    <input
                      id="staff-reg-contact"
                      type="tel"
                      placeholder="09xx-xxx-xxxx"
                      maxLength={13}
                      aria-invalid={Boolean(fieldErrors.contactNumber)}
                      aria-describedby={fieldErrors.contactNumber ? 'staff-reg-contact-error' : undefined}
                      className={`w-full px-3 py-2.5 rounded-lg text-sm border transition-[border-color,background-color,box-shadow] duration-150 font-semibold text-slate-900 outline-none focus:bg-white focus:ring-2 ${fieldErrors.contactNumber ? 'bg-rose-50/40 border-rose-500 hover:border-rose-600 focus:border-rose-600 focus:ring-rose-100' : 'bg-slate-50 border-slate-200 hover:bg-slate-100 hover:border-slate-300 focus:border-blue-500 focus:ring-blue-100'}`}
                      value={formData.contactNumber}
                      onChange={e => {
                        clearFieldError('contactNumber');
                        const digits = filterPhoneNumber(e.target.value);
                        setFormData({...formData, contactNumber: digits});
                      }}
                    />
                    {fieldErrors.contactNumber ? (
                      <p id="staff-reg-contact-error" className="text-xs font-semibold text-rose-700 dark:text-rose-400 flex items-center gap-1 pt-0.5 pl-1">
                        <AlertCircle size={13} className="shrink-0" aria-hidden="true" />
                        <span>{fieldErrors.contactNumber}</span>
                      </p>
                    ) : (
                      <p className="text-[10px] text-slate-400 font-bold pl-2 pt-1">Enter 11 digits (e.g., 09xx-xxx-xxxx or 09xxxxxxxxx)</p>
                    )}
                  </div>
                </div>
              </div>
            </div></div>

          {/* STEP 3: FAMILY */}
          <div style={getCardStyle(3)} className="p-6 bg-white rounded-xl border border-slate-200 overflow-hidden"><div className="space-y-5">
               {/* ... Family code structure remains same ... */}
               <div className="flex flex-col md:flex-row gap-4 justify-between items-end mb-4">
                 <div>
                    <h3 className="text-2xl font-black text-slate-900">Household Census</h3>
                    <p className="text-slate-500 font-medium">Please list all persons living inside the house.</p>
                 </div>
                 <div className="flex items-center gap-4">
                    <div className="bg-blue-50 px-5 py-3 rounded-2xl border border-blue-100 flex items-center gap-3">
                      <span className="text-[10px] font-bold text-blue-900 uppercase tracking-widest">Total Members</span>
                      <span className="text-2xl font-black text-blue-900">{formData.familyMembers.length}</span>
                    </div>
                 </div>
               </div>
               
               {/* "Add Member" Light Panel */}
               <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm mb-8 relative overflow-hidden">
                  <div className="relative z-10">
                     <h4 className="flex items-center gap-2 text-sm font-bold text-slate-800 mb-4 pb-2 border-b border-slate-100">
                        <Plus size={16} className="text-blue-600" /> Add Household Member
                     </h4>
                     {/* ... Family Inputs ... */}
                     <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                        <div className="md:col-span-5 space-y-1">
                           <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest pl-1">Full Name</label>
                           <input className="w-full px-3 py-2.5 rounded-lg text-sm bg-slate-50 border border-slate-200 hover:bg-slate-100 hover:border-slate-300 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-[border-color,background-color] duration-150 font-semibold text-slate-900 outline-none placeholder:text-slate-400"
                          placeholder="e.g. Juan Dela Cruz" value={tempMember.name} onChange={e => setTempMember({...tempMember, name: normalizeUppercaseValue(filterLettersAndHyphen(e.target.value))})} />
                        </div>
                        <div className="md:col-span-3 space-y-1">
                           <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest pl-1">Relationship</label>
                           <select className="w-full px-3 py-2.5 rounded-lg text-sm bg-slate-50 border border-slate-200 hover:bg-slate-100 hover:border-slate-300 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-[border-color,background-color] duration-150 font-semibold text-slate-900 outline-none cursor-pointer"
                              value={tempMember.relationship} onChange={e => setTempMember({...tempMember, relationship: e.target.value})} >
                              <option value="">Select...</option>
                              <option value="Spouse">Spouse</option>
                              <option value="Child">Child</option>
                              <option value="Sibling">Sibling</option>
                              <option value="Parent">Parent</option>
                              <option value="Grandchild">Grandchild</option>
                              <option value="Other">Other</option>
                           </select>
                        </div>
                        <div className="md:col-span-2 space-y-1">
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest pl-1">Age</label>
                            <input className="w-full px-3 py-2.5 rounded-lg text-sm bg-slate-50 border border-slate-200 hover:bg-slate-100 hover:border-slate-300 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-[border-color,background-color] duration-150 font-semibold text-slate-900 outline-none placeholder:text-slate-400"
                              placeholder="0" type="text" value={tempMember.age} onChange={e => setTempMember({...tempMember, age: filterNumbersAndHyphen(e.target.value)})} />
                        </div>
                        <div className="md:col-span-2 space-y-1">
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest pl-1">Civil Status</label>
                            <select className="w-full px-3 py-2.5 rounded-lg text-sm bg-slate-50 border border-slate-200 hover:bg-slate-100 hover:border-slate-300 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-[border-color,background-color] duration-150 font-semibold text-slate-900 outline-none cursor-pointer"
                              value={tempMember.civilStatus} onChange={e => setTempMember({...tempMember, civilStatus: e.target.value})} >
                              <option value="">Select...</option>
                              <option value="Single">Single</option>
                              <option value="Married">Married</option>
                              <option value="Widowed">Widowed</option>
                              <option value="Separated">Separated</option>
                           </select>
                        </div>
                        <div className="md:col-span-4 space-y-1">
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest pl-1">Occupation</label>
                            <input className="w-full px-3 py-2.5 rounded-lg text-sm bg-slate-50 border border-slate-200 hover:bg-slate-100 hover:border-slate-300 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-[border-color,background-color] duration-150 font-semibold text-slate-900 outline-none placeholder:text-slate-400"
                          placeholder="Work / Job" value={tempMember.occupation} onChange={e => setTempMember({...tempMember, occupation: normalizeUppercaseValue(filterLettersAndHyphen(e.target.value))})} />
                        </div>
                        <div className="md:col-span-4 space-y-1">
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest pl-1">Monthly Income</label>
                            <input className="w-full px-3 py-2.5 rounded-lg text-sm bg-slate-50 border border-slate-200 hover:bg-slate-100 hover:border-slate-300 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-[border-color,background-color] duration-150 font-semibold text-slate-900 outline-none placeholder:text-slate-400"
                              placeholder="Amount" value={tempMember.income} onChange={e => setTempMember({...tempMember, income: e.target.value.replace(/[^0-9\-\.,]/g, '')})} />
                        </div>
                        <div className="md:col-span-4 flex items-end">
                           <button type="button" onClick={addFamilyMember} className="w-full bg-systemBlue hover:bg-blue-800 text-white font-bold py-2.5 rounded-lg text-sm transition-colors duration-150 flex items-center justify-center gap-2 shadow-lg shadow-blue-100 mb-[1px]">
                              <Plus size={18} /> Add to Roster
                           </button>
                        </div>
                     </div>
                  </div>
               </div>
               
               {/* Member List Rendering (Same as before) */}
               <div className="space-y-4">
                  <h4 className="text-xs font-bold text-slate-500 mb-2 block">Current Household Roster</h4>
                  {formData.familyMembers.length > 0 ? (
                    <div className="grid grid-cols-1 gap-3">
                      {formData.familyMembers.map((member, idx) => (
                        <div key={idx} className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm hover:border-blue-100 transition-colors duration-150 flex flex-col md:flex-row md:items-center justify-between gap-4 group">
                           <div className="flex items-center gap-4">
                              <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-900 flex items-center justify-center font-black text-lg border border-blue-100">{member.name.charAt(0)}</div>
                              <div>
                                 <h5 className="font-bold text-slate-900 text-lg">{member.name}</h5>
                                 <div className="flex items-center gap-2 mt-1">
                                    <span className="bg-slate-100 text-slate-600 px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wide">{member.relationship}</span>
                                    <span className="text-xs text-slate-400 font-bold">• {member.age} years old</span>
                                 </div>
                              </div>
                           </div>
                           <div className="flex items-center gap-4 md:ml-auto border-t md:border-t-0 border-slate-50 pt-3 md:pt-0">
                                {/* ... Status/Work/Income display ... */}
                              <button onClick={() => removeFamilyMember(idx)} className="p-2 bg-white border border-slate-200 text-slate-400 hover:text-rose-500 hover:border-rose-200 rounded-xl transition-colors duration-150 ml-auto md:ml-0 shadow-sm"><Trash2 size={18} /></button>
                           </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="py-12 flex flex-col items-center justify-center border-2 border-dashed border-slate-200 rounded-3xl bg-slate-50">
                       <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center mb-4 shadow-sm border border-slate-100"><Users size={32} className="text-slate-300" /></div>
                       <p className="font-bold text-slate-400">No members added yet</p>
                       <p className="text-xs text-slate-400 mt-1 max-w-[250px] text-center">Use the form above to add everyone living in the house to the census roster.</p>
                    </div>
                  )}
               </div>
            </div></div>

          {/* STEP 4: DOCS */}
          <div style={getCardStyle(4)} className="p-6 bg-white rounded-xl border border-slate-200 overflow-hidden"><div className="space-y-8">
               {/* ... Document upload structure ... */}
               <div className="flex items-center gap-3 text-blue-900 mb-2">
                <FileText size={18} />
                <h3 className="text-xl font-black">Registry & ID Details</h3>
              </div>
              <div className="bg-slate-50 rounded-2xl p-6 border border-slate-100">
                 {/* ... FileUploadFields ... */}
                 <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <FileUploadField id="birthCert" label="Birth Certificate" accept=".pdf" value={uploadedFiles.birthCert} onChange={(e: any) => handleFileChange('birthCert', e)} />
                  <FileUploadField id="cedula" label="Cedula / CTC" accept=".pdf" value={uploadedFiles.cedula} onChange={(e: any) => handleFileChange('cedula', e)} />
                  <FileUploadField id="brgyCert" label="Brgy. Residency" accept=".pdf" value={uploadedFiles.brgyCert} onChange={(e: any) => handleFileChange('brgyCert', e)} />
                  <FileUploadField id="idPicture" label="1x1 ID Picture" accept="image/*,.pdf" value={uploadedFiles.idPicture} onChange={(e: any) => handleFileChange('idPicture', e)} />
                </div>
              </div>
              {/* ... Inputs for RRN, National ID, Emergency ... */}
               <div className="grid grid-cols-1 md:grid-cols-12 gap-4 mt-6 pt-5 border-t border-slate-100">
                <div className="space-y-1 md:col-span-4">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest pl-1">RRN No. (Optional)</label>
                  <input type="text" className="w-full px-3 py-2.5 rounded-lg text-sm bg-slate-50 border border-slate-200 hover:bg-slate-100 hover:border-slate-300 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-[border-color,background-color] duration-150 font-semibold text-slate-900 outline-none placeholder:text-slate-400"
                    value={formData.rrn} onChange={e => setUppercaseFormField('rrn', filterNumbersAndHyphen(e.target.value))} />
                </div>
                <div className="space-y-1 md:col-span-4">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest pl-1">National ID (Optional)</label>
                  <input type="text" className="w-full px-3 py-2.5 rounded-lg text-sm bg-slate-50 border border-slate-200 hover:bg-slate-100 hover:border-slate-300 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-[border-color,background-color] duration-150 font-semibold text-slate-900 outline-none placeholder:text-slate-400"
                    value={formData.nationalId} onChange={e => setUppercaseFormField('nationalId', filterNumbersAndHyphen(e.target.value))} />
                </div>
                <div className="space-y-1 md:col-span-4">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest pl-1">Mother's Maiden Name</label>
                  <input type="text" className="w-full px-3 py-2.5 rounded-lg text-sm bg-slate-50 border border-slate-200 hover:bg-slate-100 hover:border-slate-300 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-[border-color,background-color] duration-150 font-semibold text-slate-900 outline-none placeholder:text-slate-400"
                    value={formData.mothersMaidenName} onChange={e => setUppercaseFormField('mothersMaidenName', filterLettersAndHyphen(e.target.value))} />
                </div>
              </div>

              {/* Community Tax Certificate (CTC) Details */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 mt-4">
                <div className="space-y-1 md:col-span-4">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest pl-1">Community Tax Number</label>
                  <input type="text" placeholder="e.g. 12345678" className="w-full px-3 py-2.5 rounded-lg text-sm bg-slate-50 border border-slate-200 hover:bg-slate-100 hover:border-slate-300 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-[border-color,background-color] duration-150 font-semibold text-slate-900 outline-none placeholder:text-slate-400"
                    value={formData.communityTaxNumber} onChange={e => setUppercaseFormField('communityTaxNumber', filterNumbersAndHyphen(e.target.value))} />
                </div>
                <div className="space-y-1 md:col-span-4">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest pl-1">Issued On</label>
                  <input type="date" className="w-full px-3 py-2.5 rounded-lg text-sm bg-slate-50 border border-slate-200 hover:bg-slate-100 hover:border-slate-300 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-[border-color,background-color] duration-150 font-semibold text-slate-900 outline-none"
                    value={formData.issuedOn} onChange={e => setFormData(prev => ({ ...prev, issuedOn: e.target.value }))} />
                </div>
                <div className="space-y-1 md:col-span-4">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest pl-1">Issued At</label>
                  <input type="text" placeholder="e.g. Pagsanjan, Laguna" className="w-full px-3 py-2.5 rounded-lg text-sm bg-slate-50 border border-slate-200 hover:bg-slate-100 hover:border-slate-300 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-[border-color,background-color] duration-150 font-semibold text-slate-900 outline-none placeholder:text-slate-400"
                    value={formData.issuedAt} onChange={e => setUppercaseFormField('issuedAt', filterLettersAndLocation(e.target.value))} />
                </div>
              </div>
              
              {/* Password Section - Only for New Applicants */}
              {applicantType === 'new' && (
                <div className="pt-6 border-t border-slate-50 space-y-4">
                  <div className="flex items-center gap-2 text-blue-900 mb-2">
                    <Lock size={20} />
                    <h4 className="font-black text-xs uppercase tracking-widest">Account Password</h4>
                  </div>
                  <p className="text-xs text-slate-500 font-medium -mt-2 mb-4">Create a password to access your OSCA portal account. Must be at least 8 characters with a number and special character.</p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label htmlFor="staff-reg-password" className="text-[10px] font-bold text-slate-500 uppercase tracking-widest pl-1">Password *</label>
                      <div className="relative">
                        <input 
                          id="staff-reg-password"
                          type={showPassword ? "text" : "password"} 
                          placeholder="Min 8 chars, 1 number, 1 special" 
                          aria-invalid={Boolean(fieldErrors.password)}
                          aria-describedby={fieldErrors.password ? 'staff-reg-password-error' : undefined}
                          className={`w-full px-3 py-2.5 pr-10 rounded-lg text-sm border transition-[border-color,background-color,box-shadow] duration-150 font-semibold text-slate-900 outline-none focus:bg-white focus:ring-2 ${fieldErrors.password ? 'bg-rose-50/40 border-rose-500 hover:border-rose-600 focus:ring-rose-100 focus:border-rose-600' : passwordHasMin && passwordHasNumber && passwordHasSpecial ? 'bg-slate-50 border-slate-200 hover:bg-slate-100 hover:border-slate-300 focus:ring-blue-100 focus:border-blue-500' : 'bg-slate-50 border-rose-300 hover:bg-slate-100 focus:ring-rose-100 focus:border-rose-500'}`}
                          value={formData.password} 
                          onChange={e => {
                            clearFieldError('password');
                            setFormData({...formData, password: e.target.value});
                          }} 
                        />
                        <button 
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
                        >
                          {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                        </button>
                      </div>
                      {fieldErrors.password ? (
                        <p id="staff-reg-password-error" className="text-xs font-semibold text-rose-700 dark:text-rose-400 flex items-center gap-1 pt-0.5 pl-1">
                          <AlertCircle size={13} className="shrink-0" aria-hidden="true" />
                          <span>{fieldErrors.password}</span>
                        </p>
                      ) : (
                        <p className={`mt-2 text-[10px] font-bold pl-2 flex items-center gap-1 ${isPasswordRuleComplete ? 'text-emerald-600' : 'text-rose-500'}`}>
                          {isPasswordRuleComplete ? <CheckCircle size={12} /> : <AlertCircle size={12} />}
                          {nextPasswordRequirement}
                        </p>
                      )}
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="staff-reg-confirm-password" className="text-[10px] font-bold text-slate-500 uppercase tracking-widest pl-1">Confirm Password *</label>
                      <div className="relative">
                        <input 
                          id="staff-reg-confirm-password"
                          type={showConfirmPassword ? "text" : "password"} 
                          placeholder="Re-enter password" 
                          aria-invalid={Boolean(fieldErrors.confirmPassword)}
                          aria-describedby={fieldErrors.confirmPassword ? 'staff-reg-confirm-password-error' : undefined}
                          className={`w-full px-3 py-2.5 pr-10 rounded-lg text-sm border transition-[border-color,background-color,box-shadow] duration-150 font-semibold text-slate-900 outline-none focus:bg-white focus:ring-2
                            ${fieldErrors.confirmPassword
                              ? 'bg-rose-50/40 border-rose-500 hover:border-rose-600 focus:ring-rose-100 focus:border-rose-600'
                              : formData.confirmPassword && formData.password !== formData.confirmPassword 
                              ? 'bg-slate-50 border-rose-300 hover:bg-slate-100 focus:ring-rose-100 focus:border-rose-500' 
                              : formData.confirmPassword && formData.password === formData.confirmPassword
                              ? 'bg-slate-50 border-emerald-300 hover:bg-slate-100 focus:ring-emerald-100 focus:border-emerald-500'
                              : 'bg-slate-50 border-slate-200 hover:bg-slate-100 hover:border-slate-300 focus:ring-blue-100 focus:border-blue-500'}`}
                          value={formData.confirmPassword} 
                          onChange={e => {
                            clearFieldError('confirmPassword');
                            setFormData({...formData, confirmPassword: e.target.value});
                          }} 
                        />
                        <button 
                          type="button"
                          onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                          className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
                        >
                          {showConfirmPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                        </button>
                      </div>
                      {fieldErrors.confirmPassword ? (
                        <p id="staff-reg-confirm-password-error" className="text-xs font-semibold text-rose-700 dark:text-rose-400 flex items-center gap-1 pt-0.5 pl-1">
                          <AlertCircle size={13} className="shrink-0" aria-hidden="true" />
                          <span>{fieldErrors.confirmPassword}</span>
                        </p>
                      ) : formData.confirmPassword && formData.password !== formData.confirmPassword ? (
                        <p className="text-xs text-rose-500 font-bold pl-2 flex items-center gap-1">
                          <AlertCircle size={12} /> Passwords do not match
                        </p>
                      ) : null}
                      {formData.confirmPassword && formData.password === formData.confirmPassword && passwordHasMin && passwordHasNumber && passwordHasSpecial && (
                        <p className="text-xs text-emerald-600 font-bold pl-2 flex items-center gap-1">
                          <CheckCircle size={12} /> Passwords match
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}
              <div className="pt-6 border-t border-slate-50 space-y-4">
                 {/* Emergency Contact */}
                <div className="flex items-center gap-2 text-rose-500 mb-2">
                  <HeartPulse size={20} />
                  <h4 className="font-black text-xs uppercase tracking-widest">Emergency Contact</h4>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-rose-400 uppercase tracking-widest pl-1">Contact Name</label>
                    <input type="text" placeholder="e.g. Maria Dela Cruz" className="w-full px-3 py-2.5 rounded-lg text-sm bg-rose-50/50 border border-rose-200 hover:bg-rose-50 hover:border-rose-300 focus:bg-white focus:border-rose-500 focus:ring-2 focus:ring-rose-100 transition-[border-color,background-color,box-shadow] duration-150 font-semibold text-slate-900 outline-none placeholder:text-rose-300"
                      value={formData.emergencyName} onChange={e => setUppercaseFormField('emergencyName', filterLettersAndHyphen(e.target.value))} />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-rose-400 uppercase tracking-widest pl-1">Contact Number</label>
                    <input
                      type="tel"
                      placeholder="09xx-xxx-xxxx"
                      maxLength={13}
                      className="w-full px-3 py-2.5 rounded-lg text-sm bg-rose-50/50 border border-rose-200 hover:bg-rose-50 hover:border-rose-300 focus:bg-white focus:border-rose-500 focus:ring-2 focus:ring-rose-100 transition-[border-color,background-color,box-shadow] duration-150 font-semibold text-slate-900 outline-none placeholder:text-rose-300"
                      value={formData.emergencyContact}
                      onChange={e => {
                        const digits = filterPhoneNumber(e.target.value);
                        setFormData({...formData, emergencyContact: digits});
                      }}
                    />
                  </div>
                </div>
              </div>
            </div></div>

          {/* STEP 5: REVIEW - Same as before */}
          <div style={getCardStyle(5)} className="p-6 bg-white rounded-xl border border-slate-200 overflow-hidden"><div className="space-y-8">
               {/* ... Review UI ... */}
               <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <div className="flex items-center gap-3 text-blue-900">
                  <FileCheck size={18} />
                  <h3 className="text-xl font-black">Review Summary</h3>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`px-3 py-1 rounded-lg text-[10px] font-black tracking-widest uppercase ${
                    formData.pensionStatus === 'Indigent' ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-600'
                  }`}>{formData.pensionStatus}</span>
                  <span className="px-3 py-1 bg-systemBlue text-white rounded-lg text-[10px] font-black tracking-widest uppercase">{applicantType}</span>
                </div>
              </div>
               {/* Review Details... omitting code for brevity, structure identical to prev */}
               <div className="bg-slate-50 rounded-2xl p-6 border border-slate-200 grid grid-cols-1 md:grid-cols-2 gap-10">
                <div className="space-y-6">
                  <ReviewField label="OSCA ID" value={formData.oscaId} highlight={true} />
                  <ReviewField label="Applicant Name" value={`${formData.lastName}, ${formData.firstName} ${formData.middleName}${formData.extensionName ? ' ' + formData.extensionName : ''}`.trim()} fullWidth={true} />
                  <ReviewField label="Details" value={`${formData.sex} • ${formData.age} Years Old • Born ${formData.dateOfBirth}`} />
                  <ReviewField label="Mother's Maiden Name" value={formData.mothersMaidenName} fullWidth={true} />
                  <ReviewField label="Community Tax Number" value={formData.communityTaxNumber} />
                  <ReviewField label="CTC Issued On / At" value={formData.issuedOn ? `${formData.issuedOn}${formData.issuedAt ? ' • ' + formData.issuedAt : ''}` : (formData.issuedAt || '')} />
                </div>
                <div className="space-y-6">
                  <ReviewField label="Contact Info" value={formData.contactNumber} />
                  <ReviewField label="Full Address" value={`${formData.streetAddress}, Brgy. ${formData.barangay}`} fullWidth={true} />
                  <ReviewField label="National ID" value={formData.nationalId} />
                  <ReviewField label="RRN" value={formData.rrn} />
                </div>
              </div>
              
              {/* Files & Family Review Sections ... */}
              <div className="flex items-start gap-3 p-5 bg-blue-50/50 border border-blue-100 rounded-2xl">
                <AlertCircle size={20} className="text-blue-900 shrink-0 mt-0.5" />
                <p className="text-xs text-blue-900/70 font-bold leading-relaxed">By submitting, you confirm that all information provided is accurate and subject to verification by OSCA Pagsanjan.</p>
              </div>
            </div></div>
        </div>
        {/* NAVIGATION — tight to card, same width as card */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-slate-200" style={{ width: 'calc(min(980px, 94vw))', maxWidth: '100%', margin: '12px auto 0' }}>
            {step > 1 ? (
              <button type="button" onClick={handleBack} className="order-2 sm:order-1 w-full sm:w-auto px-5 py-2 rounded-xl font-bold text-sm uppercase tracking-widest text-slate-400 hover:text-slate-600 hover:bg-slate-50 hover:-translate-y-0.5 active:scale-95 flex items-center justify-center gap-2 transition-[transform,background-color,color] duration-150">
                <ArrowLeft size={16} /> Back
              </button>
            ) : <div className="hidden sm:block" />}

            <button 
              type={step === 5 ? "submit" : "button"} 
              onClick={step === 5 ? undefined : handleNextStep}
              disabled={loading}
              className={`order-1 sm:order-2 w-full sm:w-auto px-5 py-2 rounded-lg font-bold text-sm uppercase tracking-widest transition-[transform,background-color,color,box-shadow,border-color] duration-150 flex items-center justify-center gap-3 shadow-md 
                ${loading ? 'bg-slate-200 text-slate-400 cursor-not-allowed shadow-none' : (step === 5 ? 'bg-emerald-600 text-white shadow-emerald-600/20 hover:bg-emerald-700 hover:-translate-y-0.5 active:scale-95' : 'bg-slate-900 text-white border border-transparent dark:border-slate-700/80 shadow-slate-900/15 hover:bg-slate-800 hover:-translate-y-0.5 active:scale-95')}`}>
              {loading ? (
                <>
                  <RefreshCw size={16} className="animate-spin" />
                  Processing...
                </>
              ) : (
                <>
                  {step === 5 ? 'Confirm & Finalize' : (step === 4 ? 'Review Summary' : 'Next Step')}
                  <ArrowRight size={16} />
                </>
              )}
            </button>
          </div>
      </form>
      
      <ConfirmModal isOpen={isConfirmOpen} title="Finalize Registration?" variant="success" confirmLabel="Confirm Submission"
        message={isPublicUser ? "Confirm your application. You will receive a reference number shortly." : `Submit record for ${formData.firstName} to the registry?`}
        onConfirm={handleConfirmSubmit} onCancel={() => setIsConfirmOpen(false)} />

      <DuplicateRecordModal
        isOpen={isDuplicateOpen}
        duplicateData={duplicateData}
        formData={formData}
        files={actualFiles}
        currentUser={currentUser}
        notify={notify}
        onClose={() => { setIsDuplicateOpen(false); setDuplicateData(null); }}
        onDeleted={() => { setPostDeleteRedirect(true); setIsDuplicateOpen(false); setDuplicateData(null); }}
        onMerged={() => {
          setIsDuplicateOpen(false);
          setDuplicateData(null);
          if (setView) setView(ViewType.MEMBER_REGISTRY);
          else onSuccess();
        }}
      />
        </div>
      )}
    </TransitionWrapper>
  );
};

export default AddMemberForm;