export type NailCategory = string;

export const NAIL_CATEGORIES: NailCategory[] = [
  'Gel-X',
  'Polygel',
  'Manucure Russe',
  'Nail Art Douyin',
];

export type BookingStatus =
  | 'pending_deposit'
  | 'confirmed'
  | 'completed'
  | 'declined'
  | 'cancelled';

export interface ServiceItem {
  id: string;
  name: string;
  category: NailCategory;
  description: string;
  durationMin: number;
  price: number;
  originalPrice?: number;
  modelModeEnabled: boolean;
  modelPrice?: number;
  isModelOnly?: boolean;
  visible: boolean;
  image?: string;
}

export interface AddonOption {
  id: string;
  name: string;
  description: string;
  durationMin: number;
  price: number;
  visible: boolean;
}

export interface GalleryItem {
  id: string;
  title: string;
  category: NailCategory;
  caption: string;
  serviceId: string;
  addonIds: string[];
  image?: string;
  visible: boolean;
}

export interface WorkingDaySchedule {
  dayOfWeek: number; // 0 = Dimanche, 1 = Lundi ... 6 = Samedi
  label: string;
  enabled: boolean;
  startTime: string; // "HH:mm"
  endTime: string; // "HH:mm"
  breakStart?: string; // "HH:mm"
  breakEnd?: string; // "HH:mm"
}

export interface BlockedPeriod {
  id: string;
  date: string; // "YYYY-MM-DD"
  fullDay: boolean;
  startTime?: string; // "HH:mm"
  endTime?: string; // "HH:mm"
  reason: string;
}

export interface OpenSlot {
  id: string;
  date: string; // "YYYY-MM-DD"
  startTime: string; // "HH:mm"
}

export interface ChangeRequest {
  type: 'reschedule' | 'cancel';
  message: string;
  requestedAt: string;
  status: 'open' | 'resolved';
}

export interface BookingRecord {
  id: string;
  reference: string;
  ownerUid?: string;
  clientId: string;
  clientName: string;
  clientPhone: string;
  clientInstagram: string;
  serviceId: string;
  serviceName: string;
  serviceCategory: NailCategory;
  isModelRate: boolean;
  addonIds: string[];
  addonNames: string[];
  date: string; // "YYYY-MM-DD"
  startTime: string; // "HH:mm"
  endTime: string; // "HH:mm"
  totalDurationMin: number;
  subtotalPrice: number;
  discountApplied: number;
  loyaltyRewardUsed: boolean;
  totalPrice: number;
  depositAmount: number;
  notes: string;
  inspirationImage?: string;
  unlockedAddress?: string;
  status: BookingStatus;
  declineReason?: string;
  changeRequest?: ChangeRequest;
  createdAt: string;
  updatedAt: string;
}

export interface ClientCRM {
  id: string;
  name: string;
  phone: string;
  instagram: string;
  loyaltyPoints: number;
  completedVisits: number;
  privateNotes: string;
  createdAt: string;
}

export interface SalonRules {
  depositAmount: number;
  depositPercentNote: string;
  depositInstructions: string;
  latePolicy: string;
  removalPolicy: string;
  cancellationPolicy: string;
}

export interface StudioSettings {
  brandName: string;
  tagline: string;
  heroHeadline: string;
  heroSubheadline: string;
  heroImage?: string;
  collectionBannerImage?: string;
  storyText?: string;
  collectionTitle?: string;
  collectionSubtitle?: string;
  announcement: string;
  secretAddress: string;
  addressAreaHint: string;
  instagramHandle: string;
  snapchatHandle: string;
  studioPhone?: string;
  loyaltyTarget: number;
  loyaltyDiscountAmount: number;
  loyaltyRewardLabel: string;
  adminPassword: string;
  slotIntervalMin: number;
  categories?: string[];
  launchOfferActive?: boolean;
  launchOfferLabel?: string;
  priceFilterThresholds?: [number, number];
  paymentLink?: string;
  paymentLinkLabel?: string;
  manualSlotsOnly?: boolean;
  openSlots?: OpenSlot[];
  rules: SalonRules;
  weeklySchedule: WorkingDaySchedule[];
}

export interface ReviewRecord {
  id: string;
  bookingId: string;
  clientId: string;
  authorUid?: string;
  authorName: string; // Formatted public display name e.g. "Chloé M."
  serviceId: string;
  serviceName: string;
  serviceCategory: NailCategory;
  rating: number; // 1 to 5
  comment: string;
  highlights?: string[];
  verified: boolean;
  visible: boolean;
  studioReply?: string;
  serviceDate: string; // "YYYY-MM-DD"
  createdAt: string;
  updatedAt: string;
}

export interface CreateReviewInput {
  bookingId: string;
  clientId: string;
  authorUid?: string;
  authorName: string;
  serviceId: string;
  serviceName: string;
  serviceCategory: NailCategory;
  rating: number;
  comment: string;
  highlights?: string[];
  serviceDate: string;
}

export interface SalonState {
  settings: StudioSettings;
  services: ServiceItem[];
  addons: AddonOption[];
  gallery: GalleryItem[];
  blockedPeriods: BlockedPeriod[];
  clients: ClientCRM[];
  bookings: BookingRecord[];
  reviews: ReviewRecord[];
}

export interface CreateBookingInput {
  serviceId: string;
  isModelRate: boolean;
  addonIds: string[];
  date: string;
  startTime: string;
  clientName: string;
  clientPhone: string;
  clientInstagram: string;
  notes: string;
  inspirationImage?: string;
  applyLoyaltyReward: boolean;
}
