import { SalonState, WorkingDaySchedule } from '../types/salon';
import { addDaysISO, formatDateISO } from './availability';

const DEFAULT_SCHEDULE: WorkingDaySchedule[] = [
  { dayOfWeek: 1, label: 'Lundi', enabled: false, startTime: '09:30', endTime: '18:30' },
  {
    dayOfWeek: 2,
    label: 'Mardi',
    enabled: true,
    startTime: '09:30',
    endTime: '19:00',
    breakStart: '12:30',
    breakEnd: '13:30',
  },
  {
    dayOfWeek: 3,
    label: 'Mercredi',
    enabled: true,
    startTime: '09:30',
    endTime: '19:00',
    breakStart: '12:30',
    breakEnd: '13:30',
  },
  {
    dayOfWeek: 4,
    label: 'Jeudi',
    enabled: true,
    startTime: '10:00',
    endTime: '19:30',
    breakStart: '13:00',
    breakEnd: '14:00',
  },
  {
    dayOfWeek: 5,
    label: 'Vendredi',
    enabled: true,
    startTime: '09:30',
    endTime: '19:00',
    breakStart: '12:30',
    breakEnd: '13:30',
  },
  {
    dayOfWeek: 6,
    label: 'Samedi',
    enabled: true,
    startTime: '09:30',
    endTime: '17:30',
    breakStart: '12:30',
    breakEnd: '13:15',
  },
  { dayOfWeek: 0, label: 'Dimanche', enabled: false, startTime: '10:00', endTime: '17:00' },
];

function nextOpenDayISO(startOffset: number): string {
  const todayISO = formatDateISO(new Date());
  let cursor = addDaysISO(todayISO, startOffset);
  for (let i = 0; i < 14; i++) {
    const day = new Date(`${cursor}T12:00:00`).getDay();
    if (day >= 2 && day <= 6) return cursor;
    cursor = addDaysISO(cursor, 1);
  }
  return cursor;
}

export function createSeedData(): SalonState {
  const dBlock = nextOpenDayISO(6);

  return {
    settings: {
      brandName: 'Art by Lya',
      tagline: 'Onglerie privée · 95',
      heroHeadline: 'Des ongles nets, posés à ton style.',
      heroSubheadline:
        'Gel-X, Polygel, Manucure Russe et Nail Art sur rendez-vous uniquement.',
      storyText:
        'Sur rendez-vous dans le 95. Pose soignée, tenue longue durée et déco sur-mesure.',
      collectionTitle: 'Nouvelle Collection',
      collectionSubtitle: 'Art by Lya · 95',
      announcement:
        'Réservations ouvertes · Acompte pour bloquer le créneau · Val-d’Oise (95)',
      secretAddress: 'À renseigner dans Admin → Paramètres (Val-d’Oise 95)',
      addressAreaHint: 'Val-d’Oise (95) · adresse envoyée après validation',
      instagramHandle: '@artbylyas',
      snapchatHandle: 'illyana.bssng',
      loyaltyTarget: 5,
      loyaltyDiscountAmount: 10,
      loyaltyRewardLabel: '-10 € sur votre prochaine pose complète',
      adminPassword: 'lya2026',
      slotIntervalMin: 30,
      categories: ['Gel-X', 'Polygel', 'Manucure Russe', 'Nail Art Douyin'],
      launchOfferActive: true,
      launchOfferLabel: 'Offre de lancement',
      priceFilterThresholds: [35, 50],
      manualSlotsOnly: true,
      openSlots: [],
      rules: {
        depositAmount: 15,
        depositPercentNote: 'Acompte déduit du total le jour du rendez-vous',
        depositInstructions:
          'Envoie l’acompte de 15 € par PayLib / Wero ou Lydia (ou écris-moi en DM sur @artbylyas / Snap) avec ton prénom et la référence.',
        latePolicy:
          'Au-delà de 15 min de retard sans prévenir, la pose peut être simplifiée ou annulée et l’acompte est conservé.',
        removalPolicy:
          'Coche l’option « Dépose » si tu as déjà une pose (gel, Gel-X ou semi-permanent). Pas de dépose acrylique.',
        cancellationPolicy:
          'Pour déplacer ou annuler et garder ton acompte, préviens au moins 48h avant.',
      },
      weeklySchedule: DEFAULT_SCHEDULE,
    },
    services: [
      {
        id: 'srv-gelx-court',
        name: 'Pose Gel-X Court / Moyen',
        category: 'Gel-X',
        description:
          'Extensions américaines légères et résistantes, préparation cuticules douce et finition couleur unie glossy.',
        durationMin: 75,
        price: 35,
        originalPrice: 45,
        modelModeEnabled: true,
        modelPrice: 25,
        visible: true,
      },
      {
        id: 'srv-gelx-long',
        name: 'Pose Gel-X Long & Sculpté',
        category: 'Gel-X',
        description:
          'Capsules Gel-X longueur XL/amande ou ballerine avec renfort apex et brillance effet miroir.',
        durationMin: 90,
        price: 42,
        originalPrice: 52,
        modelModeEnabled: true,
        modelPrice: 30,
        visible: true,
      },
      {
        id: 'srv-polygel',
        name: 'Construction Polygel',
        category: 'Polygel',
        description:
          'Gainage ou rallongement chablon en polygel fin, ultra-naturel et solide pour une tenue 4 semaines.',
        durationMin: 105,
        price: 48,
        originalPrice: 58,
        modelModeEnabled: true,
        modelPrice: 35,
        visible: true,
      },
      {
        id: 'srv-manucure-russe',
        name: 'Manucure Russe & Gainage BIAB',
        category: 'Manucure Russe',
        description:
          'Travail minutieux des cuticules à la ponceuse, renfort base builder nude ou milky et vernis sous-cuticule.',
        durationMin: 60,
        price: 32,
        originalPrice: 42,
        modelModeEnabled: false,
        modelPrice: 25,
        visible: true,
      },
      {
        id: 'srv-douyin-signature',
        name: 'Pose Nail Art Douyin Signature',
        category: 'Nail Art Douyin',
        description:
          'Base translucide blush/jelly, effet aurora ou cat-eye, micro-relief 3D et détails inspirés de la scène asiatique.',
        durationMin: 120,
        price: 55,
        originalPrice: 68,
        modelModeEnabled: true,
        modelPrice: 40,
        visible: true,
      },
      {
        id: 'srv-remplissage',
        name: 'Remplissage Gel / Polygel',
        category: 'Polygel',
        description:
          'Entretien à 3-4 semaines de votre pose réalisée chez Art by Lya, limage de forme et nouvelle couleur.',
        durationMin: 75,
        price: 34,
        originalPrice: 44,
        modelModeEnabled: false,
        visible: true,
      },
    ],
    addons: [
      {
        id: 'add-na-simple',
        name: 'Nail Art simple',
        description: 'Points, cœurs discrets, lignes fines ou accent sur 2 à 4 ongles.',
        durationMin: 15,
        price: 8,
        visible: true,
      },
      {
        id: 'add-na-complexe',
        name: 'Nail Art complexe / 3D',
        description: 'Motifs main levée, relief gel, aura airbrush ou full set Douyin.',
        durationMin: 30,
        price: 18,
        visible: true,
      },
      {
        id: 'add-french',
        name: 'French fine / Babyboomer',
        description: 'Sourire classique, micro-french nacrée ou dégradé lacté.',
        durationMin: 15,
        price: 10,
        visible: true,
      },
      {
        id: 'add-strass',
        name: 'Strass, perles & charms',
        description: 'Pose sécurisée de cristaux, nœuds perlés ou charms métalliques.',
        durationMin: 15,
        price: 12,
        visible: true,
      },
      {
        id: 'add-foils',
        name: 'Foils / Chrome / Cat-eye',
        description: 'Poudre miroir glazed, reflets magnétiques velours ou feuilles d’or.',
        durationMin: 10,
        price: 7,
        visible: true,
      },
      {
        id: 'add-depose',
        name: 'Dépose complète',
        description: 'Retrait doux d’une ancienne pose gel, Gel-X ou semi-permanent.',
        durationMin: 20,
        price: 12,
        visible: true,
      },
      {
        id: 'add-reparation',
        name: 'Réparation d’ongle',
        description: 'Reconstruction d’un ongle cassé (par ongle).',
        durationMin: 10,
        price: 5,
        visible: true,
      },
    ],
    gallery: [
      {
        id: 'gal-1',
        title: 'Blush Jelly & Perles',
        category: 'Nail Art Douyin',
        caption: 'Dégradé rose sirop, reflets aurora et perles nacrées.',
        serviceId: 'srv-douyin-signature',
        addonIds: ['add-strass', 'add-foils'],
        visible: true,
      },
      {
        id: 'gal-2',
        title: 'Glazed Micro-French',
        category: 'Gel-X',
        caption: 'Forme amande courte, french fine et poudre miroir.',
        serviceId: 'srv-gelx-court',
        addonIds: ['add-french', 'add-foils'],
        visible: true,
      },
      {
        id: 'gal-3',
        title: 'Milky Clean Girl',
        category: 'Manucure Russe',
        caption: 'Cuticules nettes sous-cuticule et gainage lacté ultra-propre.',
        serviceId: 'srv-manucure-russe',
        addonIds: [],
        visible: true,
      },
      {
        id: 'gal-4',
        title: 'Ballerine Sculptée Nude',
        category: 'Polygel',
        caption: 'Extension fine chablon teinte pêche naturelle.',
        serviceId: 'srv-polygel',
        addonIds: ['add-na-simple'],
        visible: true,
      },
      {
        id: 'gal-5',
        title: 'Coquette Chrome XL',
        category: 'Nail Art Douyin',
        caption: 'Nœuds en relief 3D et effet cat-eye rose glacé.',
        serviceId: 'srv-douyin-signature',
        addonIds: ['add-na-complexe', 'add-strass'],
        visible: true,
      },
      {
        id: 'gal-6',
        title: 'Aura Rose Quartz',
        category: 'Gel-X',
        caption: 'Pose Gel-X longue avec halo blush diffus au centre.',
        serviceId: 'srv-gelx-long',
        addonIds: ['add-na-simple', 'add-foils'],
        visible: true,
      },
    ],
    blockedPeriods: [
      {
        id: 'blk-1',
        date: dBlock,
        fullDay: true,
        reason: 'Formation perfectionnement nail art',
      },
    ],
    clients: [],
    bookings: [],
    reviews: [],
  };
}
