export type ServiceCategory = string;

export type AppointmentStatus =
  | 'confirmed'
  | 'checked_in'
  | 'completed'
  | 'cancelled'
  | 'no_show';

export interface NailService {
  id: string;
  name: string;
  category: ServiceCategory;
  description: string;
  durationMin: number;
  price: number;
  imageKey: string;
  popular: boolean;
  active: boolean;
  updatedAt?: unknown;
}

export interface Stylist {
  id: string;
  name: string;
  role: string;
  specialty: string;
  bio: string;
  avatarKey: string;
  rating: number;
  workingDays: number[]; // 0 = Sun, 1 = Mon, ... 6 = Sat
  active: boolean;
  updatedAt?: unknown;
}

export interface LookbookEntry {
  id: string;
  title: string;
  subtitle: string;
}

export interface Appointment {
  id: string;
  userId: string;
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  serviceIds: string[];
  serviceNames: string[];
  stylistId: string;
  stylistName: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  durationMin: number;
  totalPrice: number;
  status: AppointmentStatus;
  notes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AvailabilitySlot {
  id: string;
  appointmentId: string;
  stylistId: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  durationMin: number;
  status: AppointmentStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ClientProfile {
  id: string;
  name: string;
  email: string;
  phone: string;
  preferredShape: string;
  favoriteShade: string;
  notes: string;
  visitsCount: number;
  totalSpent: number;
  lastVisitDate: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export const FIELD_LIMITS = {
  idMax: 64,
  nameMax: 100,
  emailMax: 150,
  phoneMax: 30,
  notesMax: 300,
  clientNotesMax: 400,
  descMax: 400,
  maxServicesPerBooking: 6,
};

export const STATUS_LABELS: Record<AppointmentStatus, string> = {
  confirmed: 'Confirmé',
  checked_in: 'En cabine',
  completed: 'Terminé',
  cancelled: 'Annulé',
  no_show: 'Absent',
};
