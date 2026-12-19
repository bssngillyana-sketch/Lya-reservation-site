import { LookbookEntry, NailService, Stylist } from '../types';

// No AI-generated stock photos: all slots display a clean minimal upload frame
// until the owner uploads her own photography.
export const STUDIO_IMAGES: Record<string, string> = {};

export const DEFAULT_CATEGORIES: string[] = [
  'Gainage & BIAB',
  'Extensions',
  'Nail Art',
  'Dépose & Soin',
];

export const DEFAULT_SERVICES: NailService[] = [
  {
    id: 'svc_pose_1',
    name: 'Pose Semi-Permanent',
    category: 'Gainage & BIAB',
    description: 'Préparation des cuticules, pose couleur unie et finition brillante.',
    durationMin: 60,
    price: 40,
    imageKey: 'svc_pose_1',
    popular: true,
    active: true,
  },
  {
    id: 'svc_pose_2',
    name: 'Gainage Renfort Gel',
    category: 'Gainage & BIAB',
    description: 'Renforcement naturel de l’ongle avec construction fine et résistante.',
    durationMin: 75,
    price: 55,
    imageKey: 'svc_pose_2',
    popular: true,
    active: true,
  },
  {
    id: 'svc_pose_3',
    name: 'Extensions Gel-X',
    category: 'Extensions',
    description: 'Allongement sur mesure (amande, carré ou ballerine) avec couleur au choix.',
    durationMin: 90,
    price: 65,
    imageKey: 'svc_pose_3',
    popular: true,
    active: true,
  },
  {
    id: 'svc_pose_4',
    name: 'Nail Art Sur Mesure',
    category: 'Nail Art',
    description: 'French, baby-boomer, effet chrome ou strass selon votre inspiration.',
    durationMin: 30,
    price: 15,
    imageKey: 'svc_pose_4',
    popular: false,
    active: true,
  },
];

export const DEFAULT_LOOKBOOK: LookbookEntry[] = [
  { id: 'look_1', title: 'Pose 01', subtitle: 'Cliquez pour ajouter' },
  { id: 'look_2', title: 'Pose 02', subtitle: 'Cliquez pour ajouter' },
  { id: 'look_3', title: 'Pose 03', subtitle: 'Cliquez pour ajouter' },
  { id: 'look_4', title: 'Pose 04', subtitle: 'Cliquez pour ajouter' },
  { id: 'look_5', title: 'Pose 05', subtitle: 'Cliquez pour ajouter' },
];

export const DEFAULT_STYLISTS: Stylist[] = [
  {
    id: 'sty_lya',
    name: 'Lya',
    role: 'Prothésiste ongulaire',
    specialty: 'Votre spécialité ici',
    bio: 'Présentez votre parcours et votre univers en quelques mots.',
    avatarKey: 'sty_lya',
    rating: 5.0,
    workingDays: [1, 2, 3, 4, 5, 6],
    active: true,
  },
];

export const SERVICE_CATEGORIES = DEFAULT_CATEGORIES;

export function timeToMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

export function minutesToTime(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatDuration(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h}h`;
  return `${h}h${String(m).padStart(2, '0')}`;
}

export function formatDateISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDateFr(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(date);
}

export function generateDemoDates(): string[] {
  const now = new Date();
  const dates: string[] = [];
  for (let i = 0; i < 6; i++) {
    const d = new Date(now);
    d.setDate(now.getDate() + i);
    dates.push(formatDateISO(d));
  }
  return dates;
}
