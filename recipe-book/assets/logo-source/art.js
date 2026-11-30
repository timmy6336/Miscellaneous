// Logo parts as SVG strings on a 1024 canvas.
const bowl = (fill, accent) => `
  <!-- steam -->
  <g fill="none" stroke="${fill}" stroke-width="46" stroke-linecap="round" opacity="0.92">
    <path d="M404 450 C 362 400, 446 360, 410 300 C 392 270, 400 240, 420 218"/>
    <path d="M512 436 C 470 384, 554 344, 518 282 C 500 252, 508 220, 528 196"/>
    <path d="M620 450 C 578 400, 662 360, 626 300 C 608 270, 616 240, 636 218"/>
  </g>
  <!-- bowl -->
  <path d="M236 500 H788 C788 676 664 792 512 792 C360 792 236 676 236 500 Z" fill="${fill}"/>
  <rect x="404" y="796" width="216" height="40" rx="20" fill="${fill}"/>
  <!-- rim band -->
  <path d="M236 500 H788 C787 524 784 546 779 566 H245 C240 546 237 524 236 500 Z" fill="${accent}" opacity="0.18"/>
`;
const leaf = (fill, vein) => `
  <g transform="translate(690 492) rotate(-38)">
    <path d="M0 0 C 46 -92, 186 -104, 250 -26 C 186 52, 46 62, 0 0 Z" fill="${fill}"/>
    <path d="M14 -2 C 90 -26, 160 -30, 232 -26" fill="none" stroke="${vein}" stroke-width="12" stroke-linecap="round"/>
  </g>`;
const bg = `
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#FF8A4C"/>
      <stop offset="0.55" stop-color="#EC5B2C"/>
      <stop offset="1" stop-color="#C93E1E"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.3" cy="0.2" r="0.8">
      <stop offset="0" stop-color="#fff" stop-opacity="0.22"/>
      <stop offset="1" stop-color="#fff" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1024" height="1024" fill="url(#g)"/>
  <rect width="1024" height="1024" fill="url(#glow)"/>`;
// Scale art about the centre (adaptive icons need it inside the middle ~66%).
const scaled = (s, inner) => `<g transform="translate(512 512) scale(${s}) translate(-512 -505)">${inner}</g>`;
const svg = (inner, w = 1024) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${w}" viewBox="0 0 1024 1024">${inner}</svg>`;
module.exports = {
  icon: svg(bg + scaled(0.8, bowl('#FFFFFF', '#C93E1E') + leaf('#6FCF7F', '#3F9D55'))),
  foreground: svg(scaled(0.7, bowl('#FFFFFF', '#C93E1E') + leaf('#6FCF7F', '#3F9D55'))),
  background: svg(bg),
  monochrome: svg(scaled(0.7, bowl('#FFFFFF', '#FFFFFF') + leaf('#FFFFFF', '#FFFFFF'))),
  splash: svg(scaled(0.9, bowl('#FFFFFF', '#C93E1E') + leaf('#6FCF7F', '#3F9D55'))),
  inApp: svg(bg + scaled(0.8, bowl('#FFFFFF', '#C93E1E') + leaf('#6FCF7F', '#3F9D55'))),
};
