import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const normalizeImageSrc = (value?: string | null): string | null => {
  if (!value) {
    return null;
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }

  if (/^(data:image\/.+;base64,)/.test(trimmed) || /^https?:\/\//.test(trimmed)) {
    return trimmed;
  }

  return `data:image/png;base64,${trimmed}`;
};

export const parseIsoDate = (iso?: string | null): number | null => {
  if (!iso) {
    return null;
  }

  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? null : ms;
};
