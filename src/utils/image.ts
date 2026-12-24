import type { SyntheticEvent } from 'react';

const PLACEHOLDER_IMAGE = '/placeholder-location.svg';
const API_ORIGIN = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5086/api').replace(/\/api\/?$/, '');

// Slika lokacije može biti puna adresa (https://...) ili putanja na backendu (/uploads/images/...).
export const getImageUrl = (url?: string): string => {
  const cleanUrl = (url ?? '').trim().replace(/\\/g, '/');

  if (cleanUrl === '' || cleanUrl === 'string') return PLACEHOLDER_IMAGE;
  if (/^https?:\/\//.test(cleanUrl)) return cleanUrl;

  const path = cleanUrl.startsWith('/') ? cleanUrl : `/${cleanUrl}`;
  const hasExtension = /\.(jpg|jpeg|png|webp|gif)$/i.test(path);
  return `${API_ORIGIN}${path}${hasExtension ? '' : '.jpg'}`;
};

// onError za <img>: ako se slika ne učita, prikaži zamjensku.
export const showPlaceholder = (event: SyntheticEvent<HTMLImageElement>): void => {
  const image = event.currentTarget;
  if (!image.src.endsWith(PLACEHOLDER_IMAGE)) image.src = PLACEHOLDER_IMAGE;
};
