// Rep Log logo parts as SVG strings on a 1024 canvas: a bold dumbbell.
const dumbbell = (bar, inner, outer) => `
  <g transform="rotate(-35 512 512)">
    <rect x="290" y="472" width="444" height="80" rx="40" fill="${bar}"/>
    <rect x="222" y="318" width="108" height="388" rx="46" fill="${inner}"/>
    <rect x="694" y="318" width="108" height="388" rx="46" fill="${inner}"/>
    <rect x="134" y="384" width="92" height="256" rx="40" fill="${outer}"/>
    <rect x="798" y="384" width="92" height="256" rx="40" fill="${outer}"/>
  </g>`;
const bg = `
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#6D66F7"/>
      <stop offset="0.55" stop-color="#4F46E5"/>
      <stop offset="1" stop-color="#3127B8"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.28" cy="0.18" r="0.85">
      <stop offset="0" stop-color="#fff" stop-opacity="0.22"/>
      <stop offset="1" stop-color="#fff" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1024" height="1024" fill="url(#g)"/>
  <rect width="1024" height="1024" fill="url(#glow)"/>`;
const art = (fill, shade, accent) => dumbbell(fill, fill, accent);
const scaled = (s, inner) => `<g transform="translate(512 512) scale(${s}) translate(-512 -512)">${inner}</g>`;
const svg = (inner, w = 1024) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${w}" viewBox="0 0 1024 1024">${inner}</svg>`;
module.exports = {
  icon: svg(bg + scaled(0.84, art('#FFFFFF', '#3127B8', '#FB923C'))),
  foreground: svg(scaled(0.66, art('#FFFFFF', '#3127B8', '#FB923C'))),
  background: svg(bg),
  monochrome: svg(scaled(0.66, art('#FFFFFF', '#FFFFFF', '#FFFFFF'))),
  splash: svg(scaled(0.9, art('#FFFFFF', '#3127B8', '#FB923C'))),
};
