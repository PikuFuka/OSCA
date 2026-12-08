
import React, { useState, useEffect } from 'react';
import { 
  User, Save, MapPin, FileText, 
  ArrowRight, ArrowLeft, CheckCircle,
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

const PublicRegistrationForm: React.FC<FormProps> = ({ onSuccess, onCancel, currentUser, notify, setView }) => {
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

  const getCardStyle = (index: number): React.CSSProperties => {
    const isCurrent = step === index;
    const offsetX = isCurrent ? 0 : index > step ? 18 : -18;
    return {
      width: '100%',
      position: isCurrent ? 'relative' : 'absolute',
      top: isCurrent ? undefined : 0,
      left: isCurrent ? undefined : 0,
      right: isCurrent ? undefined : 0,
      opacity: isCurrent ? 1 : 0,
      visibility: isCurrent ? 'visible' : 'hidden',
      transform: `translate3d(${offsetX}px, 0, 0)`,
      boxShadow: isCurrent
        ? '0 20px 50px -18px rgba(15, 23, 42, 0.10), 0 6px 18px -8px rgba(15, 23, 42, 0.05)'
        : 'none',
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
        addFieldError('oscaId', 'reg-osca-id', 'OSCA ID', 'OSCA ID is required');
      }
      if (!formData.lastName.trim()) {
        addFieldError('lastName', 'reg-last-name', 'Last Name', 'Last Name is required');
      }
      if (!formData.firstName.trim()) {
        addFieldError('firstName', 'reg-first-name', 'First Name', 'First Name is required');
      }
      if (!formData.dateOfBirth) {
        addFieldError('dateOfBirth', 'reg-dob', 'Date of Birth', 'Date of Birth is required');
      } else {
        const birthDate = new Date(formData.dateOfBirth);
        const today = new Date();
        let computedAge = today.getFullYear() - birthDate.getFullYear();
        const monthDiff = today.getMonth() - birthDate.getMonth();
        if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) computedAge--;
        if (computedAge < 60) {
          addFieldError(
            'dateOfBirth',
            'reg-dob',
            'Date of Birth',
            'Applicant must be at least 60 years old to register'
          );
        }
      }
    } else if (currentStep === 2) {
      if (!formData.streetAddress.trim()) {
        addFieldError('streetAddress', 'reg-street', 'Street Address', 'Street Address is required');
      }
      if (!formData.contactNumber.trim()) {
        addFieldError('contactNumber', 'reg-contact', 'Mobile / Phone Number', 'Contact Number is required');
      } else if (formData.contactNumber.replace(/\D/g, '').length !== 11) {
        addFieldError(
          'contactNumber',
          'reg-contact',
          'Mobile / Phone Number',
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
          addFieldError('password', 'reg-password', 'Password', 'Password is required');
        } else {
          if (formData.password.length < 8) {
            addFieldError('password', 'reg-password', 'Password', 'Password must be at least 8 characters');
          }
          if (!/[0-9]/.test(formData.password)) {
            addFieldError('password', 'reg-password', 'Password', 'Password must contain at least one number');
          }
          if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(formData.password)) {
            addFieldError(
              'password',
              'reg-password',
              'Password',
              'Password must contain at least one special character'
            );
          }
        }
        if (!formData.confirmPassword.trim()) {
          addFieldError(
            'confirmPassword',
            'reg-confirm-password',
            'Confirm Password',
            'Please confirm your password'
          );
        } else if (formData.password !== formData.confirmPassword) {
          addFieldError('confirmPassword', 'reg-confirm-password', 'Confirm Password', 'Passwords do not match');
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

  const FIELD_LABEL_CLS = 'block text-[14px] font-semibold text-slate-800';
  const FIELD_INPUT_CLS =
    'w-full h-[46px] px-3.5 rounded-xl border border-slate-300/95 bg-slate-50 text-[15px] font-medium text-slate-950 placeholder:font-normal placeholder:text-slate-500 shadow-[inset_0_1px_2px_rgba(15,23,42,0.03)] transition-[border-color,background-color,box-shadow] duration-150 hover:bg-slate-100/75 hover:border-slate-400 focus:bg-white focus:border-systemBlue focus:shadow-none focus:ring-4 focus:ring-systemBlue/15 outline-none';
  const FIELD_INPUT_ERROR_CLS =
    'w-full h-[46px] px-3.5 rounded-xl border border-rose-500 bg-rose-50/40 text-[15px] font-medium text-slate-950 placeholder:font-normal placeholder:text-slate-500 transition-[border-color,background-color,box-shadow] duration-150 hover:border-rose-600 focus:bg-white focus:border-rose-600 focus:ring-4 focus:ring-rose-100 outline-none';
  const FIELD_SELECT_CLS = `${FIELD_INPUT_CLS} cursor-pointer`;
  const STEP_CARD_CLS =
    'p-6 sm:p-8 bg-white rounded-[24px] border border-slate-200/90 ring-1 ring-slate-900/[0.03] overflow-hidden';

  const WIZARD_STEPS = [
    { num: 1, title: 'Identity', subtitle: 'Personal details', icon: User },
    { num: 2, title: 'Address', subtitle: 'Location & contact', icon: MapPin },
    { num: 3, title: 'Household', subtitle: 'Family members', icon: Users },
    { num: 4, title: 'Documents', subtitle: 'IDs & security', icon: FileText },
    { num: 5, title: 'Review', subtitle: 'Verify & submit', icon: CheckCircle },
  ] as const;

  const activeStepMeta = WIZARD_STEPS[step - 1] ?? WIZARD_STEPS[0];

  const ReviewField = ({
    label,
    value,
    fullWidth = false,
    highlight = false,
  }: {
    label: string;
    value: string;
    fullWidth?: boolean;
    highlight?: boolean;
  }) => (
    <div className={`${fullWidth ? 'sm:col-span-2' : 'col-span-1'} space-y-1`}>
      <p className="text-[12.5px] font-semibold text-slate-500">{label}</p>
      <div
        className={`pb-2 border-b ${
          highlight
            ? 'border-systemBlue/25 bg-blue-50/70 px-3 py-2 rounded-xl border'
            : 'border-slate-200/75'
        }`}
      >
        <p className={`text-[15px] font-semibold break-words ${highlight ? 'text-primary' : 'text-slate-900'}`}>
          {value || <span className="text-slate-400 font-normal italic text-[14px]">Not provided</span>}
        </p>
      </div>
    </div>
  );

  const FileUploadField = ({
    label,
    hint,
    id,
    accept,
    value,
    onChange,
  }: {
    label: string;
    hint: string;
    id: string;
    accept: string;
    value: string | null;
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  }) => (
    <div className="relative group">
      <label htmlFor={id} className="block w-full cursor-pointer">
        <div
          className={`min-h-[120px] rounded-2xl border-2 border-dashed transition-all duration-150 flex flex-col items-center justify-center p-4 text-center ${
            value
              ? 'border-emerald-300 bg-emerald-50/70 hover:bg-emerald-50'
              : 'border-slate-300/90 bg-white hover:border-systemBlue hover:bg-blue-50/60'
          }`}
        >
          <div
            className={`h-10 w-10 rounded-xl flex items-center justify-center mb-2.5 transition-colors ${
              value
                ? 'bg-emerald-100 text-emerald-700'
                : 'bg-slate-100 text-slate-600 group-hover:bg-systemBlue/10 group-hover:text-systemBlue'
            }`}
          >
            {value ? <FileIcon size={19} /> : <UploadCloud size={19} />}
          </div>
          <span
            className={`text-[14px] font-semibold leading-snug ${
              value ? 'text-emerald-900' : 'text-slate-800 group-hover:text-primary'
            }`}
          >
            {label}
          </span>
          {value ? (
            <>
              <span className="text-[12.5px] font-medium text-emerald-700 mt-1 truncate max-w-full px-1">
                {value}
              </span>
              <span className="text-[12px] font-semibold text-emerald-600 mt-1 underline underline-offset-2">
                Click to replace
              </span>
            </>
          ) : (
            <span className="text-[12.5px] font-medium text-slate-500 mt-1">{hint}</span>
          )}
        </div>
        <input type="file" id={id} className="hidden" accept={accept} onChange={onChange} />
      </label>
    </div>
  );

  if (mode === 'selection') {
    return (
      <div className="max-w-4xl mx-auto space-y-8 animate-in fade-in duration-300 pb-12">
        
        {/* Registration Gateway Hero */}
        <div className="text-center space-y-3 mb-8 pt-4">
          <h2 className="text-3xl md:text-4xl font-black text-slate-900 tracking-tight">Registration Gateway</h2>
          <p className="text-slate-500 font-medium max-w-lg mx-auto">
            Choose a category to begin the registration process.
          </p>
          
          {/* Workflow Indicator */}
          <div className="flex items-center justify-center gap-2 sm:gap-4 mt-6 text-[10px] font-bold uppercase tracking-widest text-slate-400">
             <span className="text-systemBlue">Select Type</span>
             <ArrowRight size={14} className="text-slate-300" />
             <span>Complete Form</span>
             <ArrowRight size={14} className="text-slate-300" />
             <span>Verification</span>
             <ArrowRight size={14} className="text-slate-300" />
             <span>Approval</span>
             <ArrowRight size={14} className="text-slate-300" />
             <span>OSCA ID</span>
          </div>
        </div>

        {/* Premium Application Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 stagger-sequence">
          <button 
            onClick={() => handleStart('new')} 
            className="motion-lift group relative bg-white p-6 sm:p-8 rounded-3xl border border-slate-200 hover:border-systemBlue transition-colors duration-base ease-out text-left shadow-sm flex flex-col h-full"
          >
            <div className="w-10 h-10 rounded-lg bg-slate-50 text-slate-400 flex items-center justify-center mb-5 group-hover:bg-blue-50 group-hover:text-systemBlue transition-colors border border-slate-100 group-hover:border-blue-100">
              <UserPlus size={18} />
            </div>
            <h3 className="text-xl font-black text-slate-900 mb-2 group-hover:text-systemBlue transition-colors">New Applicant</h3>
            <p className="text-slate-500 text-sm font-medium leading-relaxed mb-6 flex-grow">
              For senior citizens applying for their official OSCA ID for the first time.
            </p>
            <div className="inline-flex items-center gap-2 text-sm font-bold text-systemBlue group-hover:text-blue-700 mt-auto">
               Start New Registration <ArrowRight size={16} className="group-hover:translate-x-1 transition-transform" />
            </div>
          </button>

          <button 
            onClick={() => handleStart('existing')} 
            className="motion-lift group relative bg-white p-6 sm:p-8 rounded-3xl border border-slate-200 hover:border-emerald-500 transition-colors duration-base ease-out text-left shadow-sm flex flex-col h-full"
          >
            <div className="w-10 h-10 rounded-lg bg-slate-50 text-slate-400 flex items-center justify-center mb-5 group-hover:bg-emerald-50 group-hover:text-emerald-600 transition-colors border border-slate-100 group-hover:border-emerald-100">
              <UserCheck size={18} />
            </div>
            <h3 className="text-xl font-black text-slate-900 mb-2 group-hover:text-emerald-700 transition-colors">Existing Applicant</h3>
            <p className="text-slate-500 text-sm font-medium leading-relaxed mb-6 flex-grow">
              For seniors who already have an OSCA record and require updates or replacements.
            </p>
            <div className="inline-flex items-center gap-2 text-sm font-bold text-emerald-600 group-hover:text-emerald-700 mt-auto">
               Look up Member <ArrowRight size={16} className="group-hover:translate-x-1 transition-transform" />
            </div>
          </button>
        </div>

        {/* Recently Created Accounts Section (Live Activity Panel) */}
        {!isPublicUser && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-300 delay-200 mt-12">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-slate-100 text-slate-500 rounded-lg border border-slate-200">
                  <Clock size={16} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Recent Registrations</h3>
                  <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-widest mt-0.5">Live monitoring of system entries</p>
                </div>
              </div>
              <button 
                onClick={fetchRecentSeniors}
                className="p-2 text-slate-400 hover:text-systemBlue hover:bg-slate-100 rounded-lg transition-colors"
                title="Refresh List"
              >
                <RefreshCw size={16} className={loadingRecent ? 'animate-spin' : ''} />
              </button>
            </div>
            
            <div className="overflow-x-auto overflow-y-hidden no-scrollbar">
              <TransitionWrapper
                isLoading={loadingRecent}
                animateContent={false}
                subtleRise
                skeleton={
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-slate-50/50 border-b border-slate-100">
                      <tr>
                        <th className="px-6 py-3 text-xs font-semibold text-slate-500 w-1/3">Applicant Name</th>
                        <th className="px-6 py-3 text-xs font-semibold text-slate-500">Barangay</th>
                        <th className="px-6 py-3 text-xs font-semibold text-slate-500 text-center">Status</th>
                        <th className="px-6 py-3 text-xs font-semibold text-slate-500 text-right">Date Created</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {[...Array(5)].map((_, i) => (
                        <tr key={`recent-skel-${i}`}>
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-3">
                              <Skeleton.Rect className="w-8 h-8 rounded-lg shrink-0" />
                              <Skeleton.Text className="w-36 h-3.5" />
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            <Skeleton.Text className="w-24 h-3" />
                          </td>
                          <td className="px-6 py-4">
                            <div className="flex justify-center">
                              <Skeleton.Rect className="w-16 h-5 rounded-md" />
                            </div>
                          </td>
                          <td className="px-6 py-4">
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
                <thead className="bg-slate-50/50 border-b border-slate-100">
                  <tr>
                    <th className="px-6 py-3 text-xs font-semibold text-slate-500 w-1/3">Applicant Name</th>
                    <th className="px-6 py-3 text-xs font-semibold text-slate-500">Barangay</th>
                    <th className="px-6 py-3 text-xs font-semibold text-slate-500 text-center">Status</th>
                    <th className="px-6 py-3 text-xs font-semibold text-slate-500 text-right">Date Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 stagger-sequence">
                  {recentSeniors.length > 0 ? (
                    recentSeniors.map((senior) => (
                      <tr key={senior.id} className="group hover:bg-slate-50/80 transition-colors">
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-500 flex items-center justify-center text-[10px] font-bold border border-slate-200 overflow-hidden shrink-0">
                              {senior.idPhoto ? (
                                <ProfilePhoto
                                  src={senior.idPhoto}
                                  name={senior.name}
                                  fallback={<>{senior.name?.split(' ').map((n: string) => n[0]).join('')}</>}
                                />
                              ) : (
                                senior.name?.split(' ').map((n: string) => n[0]).join('')
                              )}
                            </div>
                            <span className="text-sm font-bold text-slate-900 group-hover:text-systemBlue transition-colors truncate">{senior.name}</span>
                          </div>
                        </td>
                        <td className="px-6 py-4 text-xs font-semibold text-slate-500">Brgy. {senior.barangay}</td>
                        <td className="px-6 py-4 text-center">
                          <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide border ${
                            senior.status === 'Active' ? 'bg-emerald-50 text-emerald-700 border-emerald-200/50' : 
                            senior.status === 'Pending' ? 'bg-amber-50 text-amber-700 border-amber-200/50' : 
                            'bg-slate-50 text-slate-600 border-slate-200'
                          }`}>
                            {senior.status}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-right text-[10px] font-bold text-slate-400">
                          {senior.joinedDate}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={4} className="px-6 py-16 text-center">
                         <div className="flex flex-col items-center justify-center gap-2">
                           <Inbox size={32} className="text-slate-300" strokeWidth={1.5} />
                           <p className="text-sm font-semibold text-slate-600 mt-2">No recent registrations.</p>
                           <p className="text-xs text-slate-400">Create the first registration using the options above.</p>
                         </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
              </TransitionWrapper>
            </div>
          </div>
        )}
      </div>
    );
  }

  const uploadedDocsSummary = [
    uploadedFiles.birthCert ? { label: 'Birth Certificate', file: uploadedFiles.birthCert } : null,
    uploadedFiles.cedula ? { label: 'Cedula / CTC', file: uploadedFiles.cedula } : null,
    uploadedFiles.brgyCert ? { label: 'Brgy. Residency', file: uploadedFiles.brgyCert } : null,
    uploadedFiles.idPicture ? { label: '1x1 ID Picture', file: uploadedFiles.idPicture } : null,
  ].filter(Boolean) as { label: string; file: string }[];

  return (
    <TransitionWrapper isLoading={initLoading} skeleton={<FormSkeleton />} animateContent={false}>
      {!initLoading && (
        <div className="mx-auto w-full max-w-[960px] space-y-5">
          {draftRestored && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-amber-950 shadow-sm">
              <div className="flex items-center gap-2.5 text-[13.5px] font-medium">
                <Clock size={16} className="text-amber-600 shrink-0" aria-hidden="true" />
                <span>
                  Unsaved draft restored from this browser tab. Passwords and file attachments must be re-entered.
                </span>
              </div>
              <button
                type="button"
                onClick={handleDiscardDraft}
                className="text-[13.5px] font-semibold text-amber-900 underline underline-offset-4 hover:text-amber-950"
              >
                Discard draft
              </button>
            </div>
          )}

          {/* Editorial Wizard Heading + Clean Horizontal Stepper */}
          <div className={`${isSeniorRole ? '' : 'form-header-enter '}space-y-4`}>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
              <div className="flex items-center gap-3">
                {!isPublicUser && !isSeniorRole && (
                  <button
                    type="button"
                    onClick={() => setMode('selection')}
                    aria-label="Back to registration gateway"
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-950 shadow-sm transition-colors"
                  >
                    <ArrowLeft size={18} />
                  </button>
                )}
                <div>
                  <h1 className="text-[24px] sm:text-[26px] font-bold tracking-[-0.025em] text-slate-950 leading-tight">
                    {isSeniorRole
                      ? 'Update Profile'
                      : applicantType === 'new'
                      ? 'Senior Citizen ID Application'
                      : 'Update Member Record'}
                  </h1>
                  <p className="mt-1 text-[14.5px] text-slate-600">
                    {activeStepMeta.title} &middot; {activeStepMeta.subtitle}
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center self-start sm:self-auto rounded-full bg-white border border-slate-200/90 px-3 py-1 text-[13px] font-semibold text-slate-700 tabular-nums shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                {Math.round((step / 5) * 100)}% Complete
              </span>
            </div>

            {/* Clean 5-Step Progress Rail (clickable completed steps, zero polygon clutter) */}
            <nav
              aria-label="Application progress"
              className={`${isSeniorRole ? '' : 'form-step-rail '}rounded-2xl border border-slate-200/90 bg-white px-4 py-3.5 sm:px-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-x-auto no-scrollbar`}
            >
              <ol className="flex items-center justify-between min-w-[460px]">
                {WIZARD_STEPS.map((item, idx) => {
                  const isActive = step === item.num;
                  const isCompleted = step > item.num;
                  const canJump = isCompleted;
                  return (
                    <React.Fragment key={item.num}>
                      <li className="flex items-center shrink-0">
                        <button
                          type="button"
                          disabled={!canJump}
                          onClick={() => {
                            if (canJump) {
                              setStep(item.num);
                              setFieldErrors({});
                            }
                          }}
                          aria-current={isActive ? 'step' : undefined}
                          className={`group flex items-center gap-2.5 rounded-xl px-1.5 py-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-systemBlue ${
                            canJump ? 'cursor-pointer hover:bg-slate-50' : 'cursor-default'
                          }`}
                        >
                          <span
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[13.5px] font-bold tabular-nums transition-all duration-200 ${
                              isActive
                                ? 'bg-systemBlue text-white ring-4 ring-systemBlue/15'
                                : isCompleted
                                ? 'bg-emerald-600 text-white'
                                : 'bg-slate-100 text-slate-500 border border-slate-200'
                            }`}
                          >
                            {isCompleted ? <CheckCircle size={16} strokeWidth={2.5} /> : item.num}
                          </span>
                          <span
                            className={`text-[13.5px] whitespace-nowrap transition-colors ${
                              isActive
                                ? 'font-bold text-slate-950'
                                : isCompleted
                                ? 'font-semibold text-emerald-700 group-hover:text-emerald-800'
                                : 'font-medium text-slate-500'
                            }`}
                          >
                            {item.title}
                          </span>
                        </button>
                      </li>
                      {idx < WIZARD_STEPS.length - 1 && (
                        <li aria-hidden="true" className="flex-1 mx-2 sm:mx-3">
                          <div
                            className={`h-[2px] w-full rounded-full transition-colors duration-200 ${
                              step > item.num ? 'bg-emerald-500' : 'bg-slate-200'
                            }`}
                          />
                        </li>
                      )}
                    </React.Fragment>
                  );
                })}
              </ol>
            </nav>
          </div>

          <form onSubmit={handleSubmit} className="w-full" onTouchStart={handleTouchStart} onTouchMove={handleTouchMove}>
            <div style={getTrackStyle()}>
              {/* STEP 1: IDENTITY */}
              <div style={getCardStyle(1)} className={STEP_CARD_CLS}>
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-5">
                    <div className="flex items-center gap-3.5">
                      <div className="h-10 w-10 rounded-xl bg-systemBlue/[0.08] border border-systemBlue/15 text-primary flex items-center justify-center shrink-0">
                        <User size={19} />
                      </div>
                      <div>
                        <h2 className="text-[20px] sm:text-[21px] font-bold tracking-tight text-slate-950">
                          Personal Information
                        </h2>
                        <p className="text-[14px] text-slate-600">
                          Enter your legal name and birth details as shown on your government ID.
                        </p>
                      </div>
                    </div>
                    {(isMatchFound || isSeniorRole) && (
                      <div className="flex shrink-0 items-center gap-2 bg-emerald-50 text-emerald-700 px-3.5 py-1.5 rounded-full border border-emerald-200/80 animate-in zoom-in-95">
                        <SearchCheck size={16} />
                        <span className="text-[12.5px] font-semibold">
                          {isSeniorRole ? 'Profile Linked' : 'Record Match Found'}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* OSCA ID & Pension Category Tiles */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {applicantType === 'existing' || isSeniorRole ? (
                      <div className="p-4 sm:p-5 bg-slate-50/90 rounded-2xl border border-slate-200/90">
                        <label htmlFor="reg-osca-id" className="text-[13.5px] font-semibold text-slate-700 mb-2 block">
                          OSCA ID Number
                        </label>
                        <div className="flex items-center gap-3">
                          <input
                            id="reg-osca-id"
                            type="text"
                            readOnly={isSeniorRole}
                            disabled={isSeniorRole}
                            placeholder="Enter OSCA ID"
                            aria-invalid={Boolean(fieldErrors.oscaId)}
                            aria-describedby={fieldErrors.oscaId ? 'reg-osca-id-error' : undefined}
                            className={`w-full h-[44px] px-3.5 rounded-xl border bg-white text-[18px] font-bold tracking-wider outline-none focus:ring-4 ${
                              fieldErrors.oscaId
                                ? 'border-rose-500 bg-rose-50/40 focus:border-rose-600 focus:ring-rose-100'
                                : 'border-slate-300/90 focus:border-systemBlue focus:ring-systemBlue/15'
                            } ${
                              isSeniorRole ? 'text-slate-600 bg-slate-100 cursor-not-allowed' : 'text-emerald-700'
                            }`}
                            value={formData.oscaId}
                            onChange={(e) => setUppercaseFormField('oscaId', e.target.value)}
                          />
                          {lookupLoading && (
                            <div className="w-6 h-6 border-2 border-blue-200 rounded-full border-t-systemBlue animate-spin shrink-0" />
                          )}
                        </div>
                        {fieldErrors.oscaId ? (
                          <p id="reg-osca-id-error" className="text-[13px] text-rose-700 dark:text-rose-400 font-semibold mt-2 flex items-center gap-1.5">
                            <AlertCircle size={14} className="shrink-0" aria-hidden="true" />
                            <span>{fieldErrors.oscaId}</span>
                          </p>
                        ) : (
                          <p className="text-[13px] text-slate-600 mt-2">
                            {isSeniorRole
                              ? 'This ID is linked to your active profile.'
                              : 'Enter an existing OSCA ID to load member details automatically.'}
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="p-4 sm:p-5 bg-blue-50/70 rounded-2xl border border-systemBlue/20 flex flex-col justify-between">
                        <div>
                          <span className="text-[13px] font-semibold text-primary block">OSCA ID Number</span>
                          <p className="text-[18px] font-bold text-slate-950 mt-1">Assigned upon approval</p>
                        </div>
                        <p className="text-[13px] text-slate-600 mt-2.5 leading-snug">
                          OSCA Pagsanjan will assign your official ID number once your application is verified.
                        </p>
                      </div>
                    )}

                    <div className="p-4 sm:p-5 bg-slate-50/90 rounded-2xl border border-slate-200/90">
                      <label
                        htmlFor="reg-pension-status"
                        className="text-[13.5px] font-semibold text-slate-700 mb-2 flex items-center gap-1.5"
                      >
                        <Wallet size={15} className="text-slate-500" aria-hidden="true" />
                        <span>Pension Category</span>
                      </label>
                      <select
                        id="reg-pension-status"
                        className="w-full h-[44px] px-3.5 rounded-xl border border-slate-300/95 bg-white text-[15px] font-semibold text-slate-900 cursor-pointer outline-none focus:border-systemBlue focus:ring-4 focus:ring-systemBlue/15"
                        value={formData.pensionStatus}
                        onChange={(e) => setFormData({ ...formData, pensionStatus: e.target.value })}
                      >
                        <option value="None">None</option>
                        <option value="Indigent">Indigent</option>
                        <option value="Pensioner">Pensioner</option>
                        <option value="National Social Pensioner">National Social Pensioner</option>
                        <option value="Local Social Pensioner">Local Social Pensioner</option>
                      </select>
                      <p className="text-[13px] text-slate-600 mt-2">
                        All categories may include household composition in Step 3.
                      </p>
                    </div>
                  </div>

                  {/* Full Name Section */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-[1fr_1fr_0.9fr_104px] gap-4">
                    <div className="space-y-1.5">
                      <label htmlFor="reg-last-name" className={FIELD_LABEL_CLS}>
                        Last Name <span className="text-rose-600">*</span>
                      </label>
                      <input
                        id="reg-last-name"
                        type="text"
                        placeholder="e.g. DELA CRUZ"
                        aria-invalid={Boolean(fieldErrors.lastName)}
                        aria-describedby={fieldErrors.lastName ? 'reg-last-name-error' : undefined}
                        className={fieldErrors.lastName ? FIELD_INPUT_ERROR_CLS : FIELD_INPUT_CLS}
                        value={formData.lastName}
                        onChange={(e) => setUppercaseFormField('lastName', filterLettersAndHyphen(e.target.value))}
                      />
                      {fieldErrors.lastName && (
                        <p id="reg-last-name-error" className="text-[13px] text-rose-700 dark:text-rose-400 font-semibold pt-0.5 flex items-center gap-1.5">
                          <AlertCircle size={14} className="shrink-0" aria-hidden="true" />
                          <span>{fieldErrors.lastName}</span>
                        </p>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="reg-first-name" className={FIELD_LABEL_CLS}>
                        First Name <span className="text-rose-600">*</span>
                      </label>
                      <input
                        id="reg-first-name"
                        type="text"
                        placeholder="e.g. JUAN"
                        aria-invalid={Boolean(fieldErrors.firstName)}
                        aria-describedby={fieldErrors.firstName ? 'reg-first-name-error' : undefined}
                        className={fieldErrors.firstName ? FIELD_INPUT_ERROR_CLS : FIELD_INPUT_CLS}
                        value={formData.firstName}
                        onChange={(e) => setUppercaseFormField('firstName', filterLettersAndHyphen(e.target.value))}
                      />
                      {fieldErrors.firstName && (
                        <p id="reg-first-name-error" className="text-[13px] text-rose-700 dark:text-rose-400 font-semibold pt-0.5 flex items-center gap-1.5">
                          <AlertCircle size={14} className="shrink-0" aria-hidden="true" />
                          <span>{fieldErrors.firstName}</span>
                        </p>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="reg-middle-name" className={FIELD_LABEL_CLS}>
                        Middle Name
                      </label>
                      <input
                        id="reg-middle-name"
                        type="text"
                        placeholder="e.g. SANTOS"
                        className={FIELD_INPUT_CLS}
                        value={formData.middleName}
                        onChange={(e) => setUppercaseFormField('middleName', filterLettersAndHyphen(e.target.value))}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="reg-ext-name" className={FIELD_LABEL_CLS}>
                        Suffix
                      </label>
                      <select
                        id="reg-ext-name"
                        className={FIELD_SELECT_CLS}
                        value={formData.extensionName}
                        onChange={(e) => setFormData({ ...formData, extensionName: e.target.value })}
                      >
                        <option value="">None</option>
                        <option value="Jr.">Jr.</option>
                        <option value="Sr.">Sr.</option>
                        <option value="III">III</option>
                        <option value="IV">IV</option>
                        <option value="V">V</option>
                      </select>
                    </div>
                  </div>

                  {/* Birth & Demographics Section */}
                  <div className="pt-5 border-t border-slate-100">
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-[1.15fr_0.55fr_0.85fr_1.45fr] gap-4">
                      <div className="space-y-1.5">
                        <label htmlFor="reg-dob" className={FIELD_LABEL_CLS}>
                          Date of Birth <span className="text-rose-600">*</span>
                        </label>
                        <input
                          id="reg-dob"
                          type="date"
                          aria-invalid={Boolean(fieldErrors.dateOfBirth)}
                          aria-describedby={fieldErrors.dateOfBirth ? 'reg-dob-error' : undefined}
                          className={fieldErrors.dateOfBirth ? FIELD_INPUT_ERROR_CLS : FIELD_INPUT_CLS}
                          value={formData.dateOfBirth}
                          onChange={(e) => {
                            clearFieldError('dateOfBirth');
                            setFormData({ ...formData, dateOfBirth: e.target.value });
                          }}
                        />
                        {fieldErrors.dateOfBirth && (
                          <p id="reg-dob-error" className="text-[13px] text-rose-700 dark:text-rose-400 font-semibold pt-0.5 flex items-center gap-1.5">
                            <AlertCircle size={14} className="shrink-0" aria-hidden="true" />
                            <span>{fieldErrors.dateOfBirth}</span>
                          </p>
                        )}
                      </div>
                      <div className="space-y-1.5">
                        <label htmlFor="reg-age" className={FIELD_LABEL_CLS}>
                          Age
                        </label>
                        <input
                          id="reg-age"
                          type="text"
                          readOnly
                          placeholder="Auto"
                          className="w-full h-[46px] px-3.5 rounded-xl border border-slate-200 bg-slate-100/90 text-[15px] font-semibold text-slate-700 placeholder:text-slate-400 tabular-nums cursor-not-allowed outline-none"
                          value={formData.age}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label htmlFor="reg-sex" className={FIELD_LABEL_CLS}>
                          Sex <span className="text-rose-600">*</span>
                        </label>
                        <select
                          id="reg-sex"
                          className={FIELD_SELECT_CLS}
                          value={formData.sex}
                          onChange={(e) => setFormData({ ...formData, sex: e.target.value })}
                        >
                          <option value="Male">Male</option>
                          <option value="Female">Female</option>
                        </select>
                      </div>
                      <div className="space-y-1.5">
                        <label htmlFor="reg-pob" className={FIELD_LABEL_CLS}>
                          Place of Birth
                        </label>
                        <input
                          id="reg-pob"
                          type="text"
                          placeholder="e.g. PAGSANJAN, LAGUNA"
                          className={FIELD_INPUT_CLS}
                          value={formData.placeOfBirth}
                          onChange={(e) =>
                            setUppercaseFormField('placeOfBirth', filterLettersAndLocation(e.target.value))
                          }
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* STEP 2: LOCATION & CONTACT */}
              <div style={getCardStyle(2)} className={STEP_CARD_CLS}>
                <div className="space-y-6">
                  <div className="flex items-center gap-3.5 border-b border-slate-100 pb-5">
                    <div className="h-10 w-10 rounded-xl bg-systemBlue/[0.08] border border-systemBlue/15 text-primary flex items-center justify-center shrink-0">
                      <MapPin size={19} />
                    </div>
                    <div>
                      <h2 className="text-[20px] sm:text-[21px] font-bold tracking-tight text-slate-950">
                        Address &amp; Contact
                      </h2>
                      <p className="text-[14px] text-slate-600">
                        Provide your current residence in Pagsanjan and an active phone number.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                    <div className="space-y-1.5 md:col-span-8">
                      <label htmlFor="reg-street" className={FIELD_LABEL_CLS}>
                        Street Address <span className="text-rose-600">*</span>
                      </label>
                      <input
                        id="reg-street"
                        type="text"
                        placeholder="House No., Street Name, Subdivision"
                        aria-invalid={Boolean(fieldErrors.streetAddress)}
                        aria-describedby={fieldErrors.streetAddress ? 'reg-street-error' : undefined}
                        className={fieldErrors.streetAddress ? FIELD_INPUT_ERROR_CLS : FIELD_INPUT_CLS}
                        value={formData.streetAddress}
                        onChange={(e) => setUppercaseFormField('streetAddress', e.target.value)}
                      />
                      {fieldErrors.streetAddress && (
                        <p id="reg-street-error" className="text-[13px] text-rose-700 dark:text-rose-400 font-semibold pt-0.5 flex items-center gap-1.5">
                          <AlertCircle size={14} className="shrink-0" aria-hidden="true" />
                          <span>{fieldErrors.streetAddress}</span>
                        </p>
                      )}
                    </div>
                    <div className="space-y-1.5 md:col-span-4">
                      <label htmlFor="reg-barangay" className={FIELD_LABEL_CLS}>
                        Barangay <span className="text-rose-600">*</span>
                      </label>
                      <select
                        id="reg-barangay"
                        className={FIELD_SELECT_CLS}
                        value={formData.barangay}
                        onChange={(e) => setFormData({ ...formData, barangay: e.target.value })}
                      >
                        {BARANGAYS.map((brgy) => (
                          <option key={brgy} value={brgy}>
                            {brgy}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="pt-5 border-t border-slate-100">
                    <h3 className="text-[15px] font-bold text-slate-900 mb-3.5 flex items-center gap-2">
                      <Phone size={16} className="text-primary" aria-hidden="true" />
                      <span>Contact Information</span>
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label htmlFor="reg-contact" className={FIELD_LABEL_CLS}>
                          Mobile / Phone Number <span className="text-rose-600">*</span>
                        </label>
                        <input
                          id="reg-contact"
                          type="tel"
                          placeholder="09xx-xxx-xxxx"
                          maxLength={13}
                          aria-invalid={Boolean(fieldErrors.contactNumber)}
                          aria-describedby={fieldErrors.contactNumber ? 'reg-contact-error' : undefined}
                          className={`${fieldErrors.contactNumber ? FIELD_INPUT_ERROR_CLS : FIELD_INPUT_CLS} tabular-nums`}
                          value={formData.contactNumber}
                          onChange={(e) => {
                            clearFieldError('contactNumber');
                            const digits = filterPhoneNumber(e.target.value);
                            setFormData({ ...formData, contactNumber: digits });
                          }}
                        />
                        {fieldErrors.contactNumber ? (
                          <p id="reg-contact-error" className="text-[13px] text-rose-700 dark:text-rose-400 font-semibold pt-0.5 flex items-center gap-1.5">
                            <AlertCircle size={14} className="shrink-0" aria-hidden="true" />
                            <span>{fieldErrors.contactNumber}</span>
                          </p>
                        ) : (
                          <p className="text-[13px] text-slate-600 pt-0.5">
                            Enter 11 digits (e.g., 0917-123-4567 or 09171234567).
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* STEP 3: FAMILY / HOUSEHOLD CENSUS */}
              <div style={getCardStyle(3)} className={STEP_CARD_CLS}>
                <div className="space-y-6">
                  <div className="flex flex-col sm:flex-row gap-4 justify-between sm:items-center border-b border-slate-100 pb-5">
                    <div className="flex items-center gap-3.5">
                      <div className="h-10 w-10 rounded-xl bg-systemBlue/[0.08] border border-systemBlue/15 text-primary flex items-center justify-center shrink-0">
                        <Users size={19} />
                      </div>
                      <div>
                        <h2 className="text-[20px] sm:text-[21px] font-bold tracking-tight text-slate-950">
                          Household Composition
                        </h2>
                        <p className="text-[14px] text-slate-600">
                          List family members or companions living in the same household (optional if living alone).
                        </p>
                      </div>
                    </div>
                    <div className="inline-flex items-center gap-3 self-start sm:self-auto bg-blue-50/70 px-4 py-2.5 rounded-2xl border border-systemBlue/20 shrink-0">
                      <span className="text-[13px] font-semibold text-primary">Total Members</span>
                      <span className="text-[22px] font-bold text-slate-950 tabular-nums leading-none">
                        {formData.familyMembers.length}
                      </span>
                    </div>
                  </div>

                  {/* Add Household Member Recessed Panel */}
                  <div className="bg-slate-50/85 border border-slate-200/90 rounded-2xl p-5">
                    <h3 className="flex items-center gap-2 text-[15px] font-bold text-slate-900 mb-4">
                      <Plus size={17} className="text-primary" aria-hidden="true" />
                      <span>Add Household Member</span>
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                      <div className="md:col-span-5 space-y-1.5">
                        <label htmlFor="fam-name" className={FIELD_LABEL_CLS}>
                          Full Name
                        </label>
                        <input
                          id="fam-name"
                          className={`${FIELD_INPUT_CLS} bg-white`}
                          placeholder="e.g. JUAN DELA CRUZ"
                          value={tempMember.name}
                          onChange={(e) =>
                            setTempMember({
                              ...tempMember,
                              name: normalizeUppercaseValue(filterLettersAndHyphen(e.target.value)),
                            })
                          }
                        />
                      </div>
                      <div className="md:col-span-3 space-y-1.5">
                        <label htmlFor="fam-rel" className={FIELD_LABEL_CLS}>
                          Relationship
                        </label>
                        <select
                          id="fam-rel"
                          className={`${FIELD_SELECT_CLS} bg-white`}
                          value={tempMember.relationship}
                          onChange={(e) => setTempMember({ ...tempMember, relationship: e.target.value })}
                        >
                          <option value="">Select...</option>
                          <option value="Spouse">Spouse</option>
                          <option value="Child">Child</option>
                          <option value="Sibling">Sibling</option>
                          <option value="Parent">Parent</option>
                          <option value="Grandchild">Grandchild</option>
                          <option value="Other">Other</option>
                        </select>
                      </div>
                      <div className="md:col-span-2 space-y-1.5">
                        <label htmlFor="fam-age" className={FIELD_LABEL_CLS}>
                          Age
                        </label>
                        <input
                          id="fam-age"
                          className={`${FIELD_INPUT_CLS} bg-white tabular-nums`}
                          placeholder="0"
                          type="text"
                          value={tempMember.age}
                          onChange={(e) => setTempMember({ ...tempMember, age: filterNumbersAndHyphen(e.target.value) })}
                        />
                      </div>
                      <div className="md:col-span-2 space-y-1.5">
                        <label htmlFor="fam-status" className={FIELD_LABEL_CLS}>
                          Civil Status
                        </label>
                        <select
                          id="fam-status"
                          className={`${FIELD_SELECT_CLS} bg-white`}
                          value={tempMember.civilStatus}
                          onChange={(e) => setTempMember({ ...tempMember, civilStatus: e.target.value })}
                        >
                          <option value="">Select...</option>
                          <option value="Single">Single</option>
                          <option value="Married">Married</option>
                          <option value="Widowed">Widowed</option>
                          <option value="Separated">Separated</option>
                        </select>
                      </div>
                      <div className="md:col-span-4 space-y-1.5">
                        <label htmlFor="fam-occ" className={FIELD_LABEL_CLS}>
                          Occupation
                        </label>
                        <input
                          id="fam-occ"
                          className={`${FIELD_INPUT_CLS} bg-white`}
                          placeholder="Work / Job"
                          value={tempMember.occupation}
                          onChange={(e) =>
                            setTempMember({
                              ...tempMember,
                              occupation: normalizeUppercaseValue(filterLettersAndHyphen(e.target.value)),
                            })
                          }
                        />
                      </div>
                      <div className="md:col-span-4 space-y-1.5">
                        <label htmlFor="fam-income" className={FIELD_LABEL_CLS}>
                          Monthly Income
                        </label>
                        <input
                          id="fam-income"
                          className={`${FIELD_INPUT_CLS} bg-white tabular-nums`}
                          placeholder="e.g. 15,000"
                          value={tempMember.income}
                          onChange={(e) =>
                            setTempMember({ ...tempMember, income: e.target.value.replace(/[^0-9\-\.,]/g, '') })
                          }
                        />
                      </div>
                      <div className="md:col-span-4 flex items-end">
                        <button
                          type="button"
                          onClick={addFamilyMember}
                          className="w-full h-[46px] bg-systemBlue hover:bg-primary-hover active:bg-primary-hover text-white font-semibold rounded-xl text-[15px] transition-colors duration-150 flex items-center justify-center gap-2 shadow-[0_1px_2px_rgba(15,23,42,0.08),0_8px_18px_-8px_rgba(0,122,255,0.45)]"
                        >
                          <Plus size={18} aria-hidden="true" />
                          <span>Add to Roster</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Current Household Roster */}
                  <div className="space-y-3">
                    <h3 className="text-[14.5px] font-bold text-slate-800">Current Household Roster</h3>
                    {formData.familyMembers.length > 0 ? (
                      <div className="grid grid-cols-1 gap-3">
                        {formData.familyMembers.map((member, idx) => (
                          <div
                            key={idx}
                            className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-slate-300 transition-colors duration-150 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-3.5 min-w-0">
                              <div className="w-10 h-10 rounded-xl bg-blue-50/70 text-primary flex items-center justify-center font-bold text-[16px] border border-systemBlue/15 shrink-0">
                                {member.name.charAt(0)}
                              </div>
                              <div className="min-w-0">
                                <p className="font-bold text-slate-950 text-[15.5px] truncate">{member.name}</p>
                                <div className="flex flex-wrap items-center gap-2 mt-1">
                                  <span className="bg-slate-100 text-slate-700 px-2.5 py-0.5 rounded-md text-[12.5px] font-semibold">
                                    {member.relationship}
                                  </span>
                                  {member.age && (
                                    <span className="text-[13px] text-slate-600 font-medium tabular-nums">
                                      {member.age} yrs old
                                    </span>
                                  )}
                                  {member.civilStatus && (
                                    <span className="text-[13px] text-slate-500">&middot; {member.civilStatus}</span>
                                  )}
                                  {member.occupation && (
                                    <span className="text-[13px] text-slate-500">&middot; {member.occupation}</span>
                                  )}
                                </div>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => removeFamilyMember(idx)}
                              aria-label={`Remove ${member.name}`}
                              className="self-end sm:self-center h-9 w-9 bg-white border border-slate-200 text-slate-500 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 rounded-xl grid place-items-center transition-colors duration-150 shrink-0"
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="py-10 px-4 flex flex-col items-center justify-center border-2 border-dashed border-slate-200 rounded-2xl bg-slate-50/70 text-center">
                        <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center mb-3 shadow-sm border border-slate-200/80 text-slate-400">
                          <Users size={24} />
                        </div>
                        <p className="text-[15px] font-semibold text-slate-800">No household members added yet</p>
                        <p className="text-[13.5px] text-slate-600 mt-1 max-w-md">
                          Add household members above, or proceed directly to the next step if living alone.
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* STEP 4: DOCUMENTS, ACCOUNT SECURITY & EMERGENCY CONTACT */}
              <div style={getCardStyle(4)} className={STEP_CARD_CLS}>
                <div className="space-y-7">
                  <div className="flex items-center gap-3.5 border-b border-slate-100 pb-5">
                    <div className="h-10 w-10 rounded-xl bg-systemBlue/[0.08] border border-systemBlue/15 text-primary flex items-center justify-center shrink-0">
                      <FileText size={19} />
                    </div>
                    <div>
                      <h2 className="text-[20px] sm:text-[21px] font-bold tracking-tight text-slate-950">
                        Documents, Account &amp; Emergency Contact
                      </h2>
                      <p className="text-[14px] text-slate-600">
                        Upload supporting requirements, set your portal password, and list an emergency contact.
                      </p>
                    </div>
                  </div>

                  {/* Supporting Document Upload Dropzones */}
                  <div className="bg-slate-50/85 rounded-2xl p-5 border border-slate-200/80 space-y-3.5">
                    <div>
                      <h3 className="text-[15px] font-bold text-slate-900">Supporting Documents</h3>
                      <p className="text-[13.5px] text-slate-600 mt-0.5">
                        Attach scanned copies or clear photos if available (you may also bring originals during verification).
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                      <FileUploadField
                        id="birthCert"
                        label="Birth Certificate"
                        hint="PDF file"
                        accept=".pdf"
                        value={uploadedFiles.birthCert}
                        onChange={(e) => handleFileChange('birthCert', e)}
                      />
                      <FileUploadField
                        id="cedula"
                        label="Cedula / CTC"
                        hint="PDF file"
                        accept=".pdf"
                        value={uploadedFiles.cedula}
                        onChange={(e) => handleFileChange('cedula', e)}
                      />
                      <FileUploadField
                        id="brgyCert"
                        label="Brgy. Residency"
                        hint="PDF file"
                        accept=".pdf"
                        value={uploadedFiles.brgyCert}
                        onChange={(e) => handleFileChange('brgyCert', e)}
                      />
                      <FileUploadField
                        id="idPicture"
                        label="1x1 ID Picture"
                        hint="Image or PDF"
                        accept="image/*,.pdf"
                        value={uploadedFiles.idPicture}
                        onChange={(e) => handleFileChange('idPicture', e)}
                      />
                    </div>
                  </div>

                  {/* Optional Government IDs & Personal Reference */}
                  <div className="space-y-4">
                    <h3 className="text-[15px] font-bold text-slate-900">
                      Government IDs &amp; Community Tax Details <span className="text-[13px] font-normal text-slate-500">(Optional)</span>
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="space-y-1.5">
                        <label htmlFor="reg-rrn" className={FIELD_LABEL_CLS}>
                          RRN Number
                        </label>
                        <input
                          id="reg-rrn"
                          type="text"
                          placeholder="Optional"
                          className={FIELD_INPUT_CLS}
                          value={formData.rrn}
                          onChange={(e) => setUppercaseFormField('rrn', filterNumbersAndHyphen(e.target.value))}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label htmlFor="reg-nat-id" className={FIELD_LABEL_CLS}>
                          National ID (PhilSys)
                        </label>
                        <input
                          id="reg-nat-id"
                          type="text"
                          placeholder="Optional"
                          className={FIELD_INPUT_CLS}
                          value={formData.nationalId}
                          onChange={(e) => setUppercaseFormField('nationalId', filterNumbersAndHyphen(e.target.value))}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label htmlFor="reg-mothers-maiden" className={FIELD_LABEL_CLS}>
                          Mother&apos;s Maiden Name
                        </label>
                        <input
                          id="reg-mothers-maiden"
                          type="text"
                          placeholder="Full maiden name"
                          className={FIELD_INPUT_CLS}
                          value={formData.mothersMaidenName}
                          onChange={(e) =>
                            setUppercaseFormField('mothersMaidenName', filterLettersAndHyphen(e.target.value))
                          }
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="space-y-1.5">
                        <label htmlFor="reg-ctc-num" className={FIELD_LABEL_CLS}>
                          Community Tax Number
                        </label>
                        <input
                          id="reg-ctc-num"
                          type="text"
                          placeholder="e.g. 12345678"
                          className={FIELD_INPUT_CLS}
                          value={formData.communityTaxNumber}
                          onChange={(e) =>
                            setUppercaseFormField('communityTaxNumber', filterNumbersAndHyphen(e.target.value))
                          }
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label htmlFor="reg-ctc-date" className={FIELD_LABEL_CLS}>
                          Issued On
                        </label>
                        <input
                          id="reg-ctc-date"
                          type="date"
                          className={FIELD_INPUT_CLS}
                          value={formData.issuedOn}
                          onChange={(e) => setFormData((prev) => ({ ...prev, issuedOn: e.target.value }))}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label htmlFor="reg-ctc-place" className={FIELD_LABEL_CLS}>
                          Issued At
                        </label>
                        <input
                          id="reg-ctc-place"
                          type="text"
                          placeholder="e.g. PAGSANJAN, LAGUNA"
                          className={FIELD_INPUT_CLS}
                          value={formData.issuedAt}
                          onChange={(e) =>
                            setUppercaseFormField('issuedAt', filterLettersAndLocation(e.target.value))
                          }
                        />
                      </div>
                    </div>
                  </div>

                  {/* Account Password Section - Only for New Applicants */}
                  {applicantType === 'new' && (
                    <div className="bg-slate-50/85 border border-slate-200/90 rounded-2xl p-5 space-y-4">
                      <div className="flex items-start gap-3">
                        <div className="h-9 w-9 rounded-xl bg-systemBlue/[0.08] border border-systemBlue/15 text-primary flex items-center justify-center shrink-0">
                          <Lock size={17} />
                        </div>
                        <div>
                          <h3 className="text-[15.5px] font-bold text-slate-950">Create Portal Password</h3>
                          <p className="text-[13.5px] text-slate-600 mt-0.5">
                            Used to check your application status and access your senior citizen account.
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <label htmlFor="reg-password" className={FIELD_LABEL_CLS}>
                            Password <span className="text-rose-600">*</span>
                          </label>
                          <div className="relative">
                            <input
                              id="reg-password"
                              type={showPassword ? 'text' : 'password'}
                              placeholder="Enter a secure password"
                              autoComplete="new-password"
                              aria-invalid={Boolean(fieldErrors.password)}
                              aria-describedby={fieldErrors.password ? 'reg-password-error' : undefined}
                              className={`w-full h-[46px] pl-3.5 pr-11 rounded-xl border text-[15px] font-medium text-slate-950 placeholder:font-normal placeholder:text-slate-500 transition-[border-color,background-color,box-shadow] duration-150 outline-none focus:ring-4 ${
                                fieldErrors.password
                                  ? 'bg-rose-50/40 border-rose-500 focus:bg-white focus:border-rose-600 focus:ring-rose-100'
                                  : formData.password.length === 0
                                  ? 'bg-white border-slate-300/95 hover:border-slate-400 focus:border-systemBlue focus:ring-systemBlue/15'
                                  : isPasswordRuleComplete
                                  ? 'bg-white border-emerald-400 focus:border-emerald-500 focus:ring-emerald-100'
                                  : 'bg-white border-rose-300 focus:border-rose-500 focus:ring-rose-100'
                              }`}
                              value={formData.password}
                              onChange={(e) => {
                                clearFieldError('password');
                                setFormData({ ...formData, password: e.target.value });
                              }}
                            />
                            <button
                              type="button"
                              onClick={() => setShowPassword(!showPassword)}
                              aria-label={showPassword ? 'Hide password' : 'Show password'}
                              className="absolute right-1.5 top-1/2 -translate-y-1/2 h-9 w-9 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-950 grid place-items-center transition-colors"
                            >
                              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                            </button>
                          </div>
                          {fieldErrors.password && (
                            <p id="reg-password-error" className="text-[13px] text-rose-700 dark:text-rose-400 font-semibold pt-0.5 flex items-center gap-1.5">
                              <AlertCircle size={14} className="shrink-0" aria-hidden="true" />
                              <span>{fieldErrors.password}</span>
                            </p>
                          )}
                          {/* Live Password Rule Pills */}
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            {[
                              { label: '8+ characters', met: passwordHasMin },
                              { label: '1 number', met: passwordHasNumber },
                              { label: '1 symbol', met: passwordHasSpecial },
                            ].map((rule) => (
                              <span
                                key={rule.label}
                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[12.5px] font-medium border transition-colors ${
                                  rule.met
                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                    : 'bg-white border-slate-200 text-slate-600'
                                }`}
                              >
                                <CheckCircle
                                  size={12}
                                  className={rule.met ? 'text-emerald-600' : 'text-slate-300'}
                                  aria-hidden="true"
                                />
                                <span>{rule.label}</span>
                              </span>
                            ))}
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <label htmlFor="reg-confirm-password" className={FIELD_LABEL_CLS}>
                            Confirm Password <span className="text-rose-600">*</span>
                          </label>
                          <div className="relative">
                            <input
                              id="reg-confirm-password"
                              type={showConfirmPassword ? 'text' : 'password'}
                              placeholder="Re-enter your password"
                              autoComplete="new-password"
                              aria-invalid={Boolean(fieldErrors.confirmPassword)}
                              aria-describedby={fieldErrors.confirmPassword ? 'reg-confirm-password-error' : undefined}
                              className={`w-full h-[46px] pl-3.5 pr-11 rounded-xl border text-[15px] font-medium text-slate-950 placeholder:font-normal placeholder:text-slate-500 transition-[border-color,background-color,box-shadow] duration-150 outline-none focus:ring-4 ${
                                fieldErrors.confirmPassword
                                  ? 'bg-rose-50/40 border-rose-500 focus:bg-white focus:border-rose-600 focus:ring-rose-100'
                                  : formData.confirmPassword && formData.password !== formData.confirmPassword
                                  ? 'bg-white border-rose-300 focus:border-rose-500 focus:ring-rose-100'
                                  : formData.confirmPassword && formData.password === formData.confirmPassword
                                  ? 'bg-white border-emerald-400 focus:border-emerald-500 focus:ring-emerald-100'
                                  : 'bg-white border-slate-300/95 hover:border-slate-400 focus:border-systemBlue focus:ring-systemBlue/15'
                              }`}
                              value={formData.confirmPassword}
                              onChange={(e) => {
                                clearFieldError('confirmPassword');
                                setFormData({ ...formData, confirmPassword: e.target.value });
                              }}
                            />
                            <button
                              type="button"
                              onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                              aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                              className="absolute right-1.5 top-1/2 -translate-y-1/2 h-9 w-9 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-950 grid place-items-center transition-colors"
                            >
                              {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                            </button>
                          </div>
                          {fieldErrors.confirmPassword ? (
                            <p id="reg-confirm-password-error" className="text-[13px] text-rose-700 dark:text-rose-400 font-semibold pt-0.5 flex items-center gap-1.5">
                              <AlertCircle size={14} className="shrink-0" aria-hidden="true" />
                              <span>{fieldErrors.confirmPassword}</span>
                            </p>
                          ) : formData.confirmPassword && formData.password !== formData.confirmPassword ? (
                            <p className="text-[13px] text-rose-600 font-medium pt-0.5 flex items-center gap-1.5">
                              <AlertCircle size={14} aria-hidden="true" />
                              <span>Passwords do not match</span>
                            </p>
                          ) : null}
                          {formData.confirmPassword &&
                            formData.password === formData.confirmPassword &&
                            isPasswordRuleComplete && (
                              <p className="text-[13px] text-emerald-700 font-medium pt-0.5 flex items-center gap-1.5">
                                <CheckCircle size={14} aria-hidden="true" />
                                <span>Passwords match</span>
                              </p>
                            )}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Emergency Contact */}
                  <div className="pt-5 border-t border-slate-100 space-y-4">
                    <div className="flex items-center gap-2.5">
                      <div className="h-8 w-8 rounded-lg bg-rose-50 border border-rose-200/80 text-rose-600 flex items-center justify-center shrink-0">
                        <HeartPulse size={16} />
                      </div>
                      <div>
                        <h3 className="text-[15px] font-bold text-slate-900">Emergency Contact</h3>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label htmlFor="reg-emerg-name" className={FIELD_LABEL_CLS}>
                          Contact Person Name
                        </label>
                        <input
                          id="reg-emerg-name"
                          type="text"
                          placeholder="e.g. MARIA DELA CRUZ"
                          className={FIELD_INPUT_CLS}
                          value={formData.emergencyName}
                          onChange={(e) =>
                            setUppercaseFormField('emergencyName', filterLettersAndHyphen(e.target.value))
                          }
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label htmlFor="reg-emerg-phone" className={FIELD_LABEL_CLS}>
                          Contact Person Phone
                        </label>
                        <input
                          id="reg-emerg-phone"
                          type="tel"
                          placeholder="09xx-xxx-xxxx"
                          maxLength={13}
                          className={`${FIELD_INPUT_CLS} tabular-nums`}
                          value={formData.emergencyContact}
                          onChange={(e) => {
                            const digits = filterPhoneNumber(e.target.value);
                            setFormData({ ...formData, emergencyContact: digits });
                          }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* STEP 5: REVIEW & CONFIRM */}
              <div style={getCardStyle(5)} className={STEP_CARD_CLS}>
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-5">
                    <div className="flex items-center gap-3.5">
                      <div className="h-10 w-10 rounded-xl bg-emerald-50 border border-emerald-200/80 text-emerald-700 flex items-center justify-center shrink-0">
                        <FileCheck size={19} />
                      </div>
                      <div>
                        <h2 className="text-[20px] sm:text-[21px] font-bold tracking-tight text-slate-950">
                          Review Your Application
                        </h2>
                        <p className="text-[14px] text-slate-600">
                          Confirm all details below before submitting to OSCA Pagsanjan.
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-3 py-1 rounded-full text-[12.5px] font-semibold border ${
                          formData.pensionStatus === 'Indigent'
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        {formData.pensionStatus}
                      </span>
                      <span className="px-3 py-1 bg-systemBlue/[0.08] text-primary border border-systemBlue/20 rounded-full text-[12.5px] font-semibold capitalize">
                        {applicantType === 'new' ? 'New Applicant' : 'Existing Record'}
                      </span>
                    </div>
                  </div>

                  <div className="bg-slate-50/85 rounded-2xl p-5 sm:p-6 border border-slate-200/90 grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-5">
                    <ReviewField
                      label="OSCA ID"
                      value={formData.oscaId || (applicantType === 'new' ? 'Assigned upon approval' : '')}
                      highlight={true}
                    />
                    <ReviewField label="Contact Number" value={formData.contactNumber} />
                    <ReviewField
                      label="Full Name"
                      value={`${formData.lastName}, ${formData.firstName} ${formData.middleName}${
                        formData.extensionName ? ' ' + formData.extensionName : ''
                      }`.trim()}
                      fullWidth={true}
                    />
                    <ReviewField
                      label="Demographics"
                      value={`${formData.sex} · ${formData.age ? `${formData.age} years old` : 'Age pending'} · Born ${
                        formData.dateOfBirth || '—'
                      }`}
                    />
                    <ReviewField label="Place of Birth" value={formData.placeOfBirth} />
                    <ReviewField
                      label="Full Address"
                      value={`${formData.streetAddress}, Brgy. ${formData.barangay}`}
                      fullWidth={true}
                    />
                    <ReviewField label="Mother's Maiden Name" value={formData.mothersMaidenName} />
                    <ReviewField
                      label="Emergency Contact"
                      value={
                        formData.emergencyName || formData.emergencyContact
                          ? [formData.emergencyName, formData.emergencyContact].filter(Boolean).join(' · ')
                          : ''
                      }
                    />
                    <ReviewField label="National ID" value={formData.nationalId} />
                    <ReviewField label="RRN" value={formData.rrn} />
                    <ReviewField label="Community Tax Number" value={formData.communityTaxNumber} />
                    <ReviewField
                      label="CTC Issued On / At"
                      value={
                        formData.issuedOn
                          ? `${formData.issuedOn}${formData.issuedAt ? ' · ' + formData.issuedAt : ''}`
                          : formData.issuedAt || ''
                      }
                    />
                  </div>

                  {/* Household & Attachments Quick Summary */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="rounded-2xl border border-slate-200/90 bg-white p-4">
                      <p className="text-[13px] font-semibold text-slate-500">Household Members</p>
                      <p className="mt-1 text-[16px] font-bold text-slate-950 tabular-nums">
                        {formData.familyMembers.length === 0
                          ? 'Living alone / None listed'
                          : `${formData.familyMembers.length} member${formData.familyMembers.length > 1 ? 's' : ''} listed`}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-slate-200/90 bg-white p-4">
                      <p className="text-[13px] font-semibold text-slate-500">Attached Documents</p>
                      <p className="mt-1 text-[15px] font-semibold text-slate-950">
                        {uploadedDocsSummary.length === 0
                          ? 'No digital files attached yet'
                          : uploadedDocsSummary.map((d) => d.label).join(', ')}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 p-4 bg-blue-50/70 border border-systemBlue/20 rounded-2xl">
                    <AlertCircle size={19} className="text-primary shrink-0 mt-0.5" aria-hidden="true" />
                    <p className="text-[14px] text-slate-700 font-medium leading-relaxed">
                      By submitting this application, you confirm that all details provided are true and accurate, subject to verification by OSCA Pagsanjan.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Clean Navigation Bar Aligned with the Card */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 mt-4">
              {step > 1 ? (
                <button
                  type="button"
                  onClick={handleBack}
                  className="order-2 sm:order-1 w-full sm:w-auto h-[46px] px-5 rounded-xl border border-slate-300/95 bg-white hover:bg-slate-50 hover:border-slate-400 text-[15px] font-semibold text-slate-800 hover:text-slate-950 shadow-[0_1px_2px_rgba(15,23,42,0.04)] inline-flex items-center justify-center gap-2 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-systemBlue"
                >
                  <ArrowLeft size={17} aria-hidden="true" />
                  <span>Previous Step</span>
                </button>
              ) : (
                <div className="hidden sm:block" />
              )}

              <button
                type={step === 5 ? 'submit' : 'button'}
                onClick={step === 5 ? undefined : handleNextStep}
                disabled={loading}
                className={`order-1 sm:order-2 w-full sm:w-auto h-[46px] px-6 rounded-xl text-[15px] font-semibold transition-all duration-150 inline-flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-4 ${
                  loading
                    ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                    : step === 5
                    ? 'bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white shadow-[0_1px_2px_rgba(15,23,42,0.08),0_10px_22px_-8px_rgba(5,150,105,0.45),inset_0_1px_0_rgba(255,255,255,0.2)] focus-visible:ring-emerald-200'
                    : 'bg-systemBlue hover:bg-primary-hover active:bg-primary-hover text-white shadow-[0_1px_2px_rgba(15,23,42,0.08),0_10px_22px_-8px_rgba(0,122,255,0.46),inset_0_1px_0_rgba(255,255,255,0.22)] focus-visible:ring-[#007aff]/25'
                }`}
              >
                {loading ? (
                  <>
                    <RefreshCw size={16} className="animate-spin" aria-hidden="true" />
                    <span>Submitting...</span>
                  </>
                ) : (
                  <>
                    <span>{step === 5 ? 'Confirm & Submit Application' : step === 4 ? 'Review Application' : 'Continue'}</span>
                    <ArrowRight size={17} aria-hidden="true" />
                  </>
                )}
              </button>
            </div>
          </form>

          <ConfirmModal
            isOpen={isConfirmOpen}
            title="Finalize Registration?"
            variant="success"
            confirmLabel="Confirm Submission"
            message={
              isPublicUser
                ? 'Confirm your application. You will receive your OSCA ID assignment upon office verification.'
                : `Submit record for ${formData.firstName} to the registry?`
            }
            onConfirm={handleConfirmSubmit}
            onCancel={() => setIsConfirmOpen(false)}
          />

          <DuplicateRecordModal
            isOpen={isDuplicateOpen}
            duplicateData={duplicateData}
            formData={formData}
            files={actualFiles}
            currentUser={currentUser}
            notify={notify}
            onClose={() => {
              setIsDuplicateOpen(false);
              setDuplicateData(null);
            }}
            onDeleted={() => {
              setPostDeleteRedirect(true);
              setIsDuplicateOpen(false);
              setDuplicateData(null);
            }}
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

export default PublicRegistrationForm;