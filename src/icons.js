// The pictures in the weapon box at the top right.
const svg = body => `<svg viewBox="0 0 96 56" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const shell = 'fill="#eef3fa" stroke="#0b0f14" stroke-width="1.5"', dark = 'fill="#8e9bb0" stroke="#0b0f14" stroke-width="1.5"';
const lit = (colour, width = 2.5) => `fill="none" stroke="${colour}" stroke-width="${width}"`;
export const ICONS = {
  // a clenched fist: four knuckles, the thumb across them, and the wrist
  hands: svg(`<path ${shell} d="M26 20q0-6 6-6 3 0 5 2 1-6 7-6 5 0 6 4 2-4 7-3 5 1 5 6 2-3 6-2 5 1 5 7v12q0 8-6 12l-4 3v6H36v-7l-6-6q-4-4-4-10z"/>
    <path ${lit('#0b0f14', 1.8)} d="M37 16v13M50 14v14M62 17v12"/>
    <path ${shell} d="M27 30q4-4 10-3l18 3q5 1 4 5t-6 4l-11-1q4 5-1 8"/>
    <path ${lit('#0b0f14', 1.8)} d="M36 49h27"/>`),
  bat: svg(`<g transform="rotate(-32 48 28)"><path fill="#c0261c" stroke="#0b0f14" stroke-width="1.5" d="M4 24h26v8H4z"/><path ${lit('#0b0f14', 1.5)} d="M10 24l-2 8M16 24l-2 8M22 24l-2 8M28 24l-2 8"/>
    <path fill="#e2bd80" stroke="#0b0f14" stroke-width="1.5" d="M30 25l8-1q4-6 10-6h41q5 0 5 10t-5 10H48q-6 0-10-6l-8-1z"/>
    <path ${lit('#a8854f', 2)} d="M42 28h40"/><path fill="#c0261c" d="M56 21h22l4 4-4 4H56z"/></g>`),
  blaster: svg(`<path ${shell} d="M18 18l8-7h34l10 5v12l-12 4H20z"/><path ${dark} d="M22 32h22l-6 20H22l2-12z"/><path ${lit('#eef3fa', 2)} d="M44 32q2 10-7 9"/>
    <path ${dark} d="M70 18h14v9H70z"/><path ${shell} d="M84 14h7v17h-7z"/><path ${lit('#53e0ff', 3)} d="M73 15v15M80 15v15M29 21h18M29 26h18"/>
    <path ${dark} d="M32 6h24v5H32zM62 6h4v10h-4z"/><path ${lit('#0b0f14', 1.5)} d="M25 40h12M24 45h11M54 16l-4 12M60 16l-4 12"/>`),
  breaker: svg(`<path ${dark} d="M2 18h16v12l-10 8H2z"/><path ${shell} d="M18 16l8-6h22l6 6v20H18z"/><path ${dark} d="M24 36h11l-4 17H21zM50 36h10l-2 12h-9z"/>
    <path ${shell} d="M54 13h36v8H54zM54 31h36v8H54z"/><path ${lit('#ff8a2a', 5)} d="M55 26h38"/><path ${lit('#eef3fa', 3)} d="M62 19v14M72 19v14M82 19v14"/>
    <path ${dark} d="M89 11h6v12h-6zM89 29h6v12h-6zM30 3h18v7H30z"/><circle ${dark} cx="43" cy="37" r="10"/><circle cx="43" cy="37" r="4" fill="#ff8a2a"/>
    <path ${lit('#0b0f14', 1.5)} d="M25 19l-3 13M31 19l-3 13M37 19l-3 13"/>`),
  emp: svg(`<circle ${dark} cx="46" cy="33" r="20"/><circle cx="46" cy="33" r="11" fill="#a68bff"/><path ${lit('#eef3fa', 3)} d="M26 33h40M46 13q-20 20 0 40M46 13q20 20 0 40"/>
    <path ${shell} d="M39 8h14v8H39z"/><path ${shell} d="M52 9l14 3 6 16-5 1-6-13-9-2z"/><circle ${lit('#eef3fa', 2.5)} cx="32" cy="9" r="6"/>
    <path ${lit('#a68bff')} d="M16 25l-6-3M17 42l-7 4M77 41l8 4"/>`),
};
