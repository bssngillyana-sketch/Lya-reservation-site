import { LookbookEntry, NailService, Stylist } from '../types';
import {
  DEFAULT_CATEGORIES,
  DEFAULT_LOOKBOOK,
  DEFAULT_SERVICES,
  DEFAULT_STYLISTS,
} from '../data/catalogDefaults';

export type CustomImageMap = Record<string, string>;

const IMAGES_KEY = 'artbylya_custom_images_v2';
const SERVICES_KEY = 'artbylya_custom_services_v2';
const CATEGORIES_KEY = 'artbylya_custom_categories_v2';
const LOOKBOOK_KEY = 'artbylya_custom_lookbook_v2';
const STYLISTS_KEY = 'artbylya_custom_stylists_v2';

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function saveJson<T>(key: string, value: T): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function loadCustomImages(): CustomImageMap {
  const data = loadJson<CustomImageMap>(IMAGES_KEY, {});
  return data && typeof data === 'object' ? data : {};
}

export function saveCustomImages(map: CustomImageMap): boolean {
  return saveJson(IMAGES_KEY, map);
}

export function loadCustomServices(): NailService[] {
  const list = loadJson<NailService[] | null>(SERVICES_KEY, null);
  return Array.isArray(list) ? list : DEFAULT_SERVICES;
}

export function saveCustomServices(services: NailService[]): boolean {
  return saveJson(SERVICES_KEY, services);
}

export function loadCustomCategories(): string[] {
  const list = loadJson<string[] | null>(CATEGORIES_KEY, null);
  return Array.isArray(list) && list.length > 0 ? list : DEFAULT_CATEGORIES;
}

export function saveCustomCategories(categories: string[]): boolean {
  return saveJson(CATEGORIES_KEY, categories);
}

export function loadCustomLookbook(): LookbookEntry[] {
  const list = loadJson<LookbookEntry[] | null>(LOOKBOOK_KEY, null);
  return Array.isArray(list) && list.length > 0 ? list : DEFAULT_LOOKBOOK;
}

export function saveCustomLookbook(items: LookbookEntry[]): boolean {
  return saveJson(LOOKBOOK_KEY, items);
}

export function loadCustomStylists(): Stylist[] {
  const list = loadJson<Stylist[] | null>(STYLISTS_KEY, null);
  return Array.isArray(list) && list.length > 0 ? list : DEFAULT_STYLISTS;
}

export function saveCustomStylists(stylists: Stylist[]): boolean {
  return saveJson(STYLISTS_KEY, stylists);
}

export function resolveStudioImage(
  customImages: CustomImageMap,
  primaryKey: string,
  fallbackKey?: string,
): string {
  return customImages[primaryKey] || (fallbackKey ? customImages[fallbackKey] : '') || '';
}

export function compressImageFile(
  file: File,
  maxDimension = 1200,
  quality = 0.84,
): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Format non supporté. Choisissez une image JPG, PNG ou WebP.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Impossible de lire ce fichier.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Image invalide ou corrompue.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Erreur de traitement de l’image.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function renderImageToDataUrl(
  img: HTMLImageElement,
  maxDimension: number,
  maxDataUrlChars: number,
): string {
  const qualitySteps = [0.82, 0.72, 0.62, 0.52, 0.42, 0.34];
  let dim = Math.max(240, maxDimension);

  for (let pass = 0; pass < 4; pass++) {
    let { width, height } = img;
    if (width > dim || height > dim) {
      if (width >= height) {
        height = Math.max(1, Math.round((height * dim) / width));
        width = dim;
      } else {
        width = Math.max(1, Math.round((width * dim) / height));
        height = dim;
      }
    }
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Erreur de traitement de l’image.');
    }
    ctx.drawImage(img, 0, 0, width, height);

    for (const q of qualitySteps) {
      const candidate = canvas.toDataURL('image/jpeg', q);
      if (candidate.length <= maxDataUrlChars) {
        return candidate;
      }
    }
    dim = Math.max(240, Math.round(dim * 0.78));
  }

  throw new Error('Image trop volumineuse après compression. Essayez une photo plus légère.');
}

export function compressDataUrlForCloud(
  dataUrl: string,
  maxDimension = 900,
  maxDataUrlChars = 320_000,
): Promise<string> {
  if (
    dataUrl.length <= maxDataUrlChars &&
    /^data:image\/(jpeg|jpg|png|webp);base64,/i.test(dataUrl)
  ) {
    return Promise.resolve(dataUrl);
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onerror = () => reject(new Error('Image invalide ou corrompue.'));
    img.onload = () => {
      try {
        resolve(renderImageToDataUrl(img, maxDimension, maxDataUrlChars));
      } catch (err) {
        reject(err);
      }
    };
    img.src = dataUrl;
  });
}

export function compressImageForCloud(
  file: File,
  maxDimension = 900,
  maxDataUrlChars = 320_000,
): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Format non supporté. Choisissez une image JPG, PNG ou WebP.'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Impossible de lire ce fichier.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Image invalide ou corrompue.'));
      img.onload = () => {
        try {
          resolve(renderImageToDataUrl(img, maxDimension, maxDataUrlChars));
        } catch (err) {
          reject(err);
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

