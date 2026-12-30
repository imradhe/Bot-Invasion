// White silhouettes for the weapon box at the top right.
const svg = body => `<svg viewBox="0 0 64 40" stroke-width="0" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
export const ICONS = {
  hands: svg('<path d="M22 37l-9-13c-2-3 1-6 4-4l5 5V8c0-4 5-4 5 0v11V5c0-4 5-4 5 0v14V6c0-4 5-4 5 0v14V10c0-4 5-4 5 0v17c0 6-4 10-9 10z"/>'),
  bat: svg('<path d="M8 33l8-8 4 4-8 8z"/><path d="M15 24L44 3q3-2 6 1l5 5q3 3 0 6L25 34z"/>'),
  blaster: svg('<path d="M6 12h38l4-4h12v12H48l-3 3H31l-5 14H15l4-14H6z"/><path d="M22 6h18v4H22z"/>'),
  breaker: svg('<path d="M4 13h10V8h28v5h6l10-7v22l-10-7h-6v5H30l-3 11h-9l2-11h-6v-5H4z"/>'),
  emp: svg('<circle cx="30" cy="24" r="13"/><path d="M25 5h10v7H25z"/><path d="M35 6q12 0 12 12" fill="none" stroke-width="3"/><path d="M31 15l-7 11h6l-2 8 9-12h-6z" fill="#14181d" stroke="none"/>'),
};
