// Shared UI — used across all features (modular: import from @/shared/components)
export { default as Skeleton } from '../../components/Skeleton';
export { default as Toast } from '../../components/Toast';
export { default as ConfirmModal } from '../../components/ConfirmModal';
export { default as TransitionWrapper } from '../../components/TransitionWrapper';
export { default as Header } from '../../components/Header';
export { default as Sidebar } from '../../components/Sidebar';
export { default as ErrorBoundary } from '../../components/ErrorBoundary';
export { default as ProfilePhoto } from './ProfilePhoto';
export { SeniorInfoModal } from './SeniorInfoModal';
export { ImageCarousel } from './ImageCarousel';
export type { CarouselImage, ImageCarouselProps } from './ImageCarousel';
export { AvailableOscaIdPicker, sortVacanciesForReuse } from './AvailableOscaIdPicker';
export type { AvailableOscaIdItem, AvailableOscaIdPickerProps } from './AvailableOscaIdPicker';
export {
  BirthdayCelebrantsPanel,
  BirthdayCelebrantCard,
  formatPersonName,
  getCelebrantInitials,
  getCelebrantAvatarColor,
  getCelebrantDisplayName,
} from './BirthdayCelebrantsSection';
export type {
  BirthdayCelebrant,
  BirthdayGreetingStatus,
} from './BirthdayCelebrantsSection';
