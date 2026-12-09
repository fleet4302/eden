import { FONTS, PALETTE } from '../data/palette';

/** Writes palette tokens as CSS custom properties so CSS never hard-codes colours. */
export function applyThemeVars(root: HTMLElement = document.documentElement): void {
  for (const [k, v] of Object.entries(PALETTE.ui)) root.style.setProperty(`--ui-${kebab(k)}`, v);
  for (const [k, v] of Object.entries(PALETTE.world))
    root.style.setProperty(`--world-${kebab(k)}`, v);
  root.style.setProperty('--font-sans', FONTS.sans);
  root.style.setProperty('--font-serif', FONTS.serif);
}

function kebab(s: string): string {
  return s.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
}
