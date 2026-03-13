import { mkdir } from "node:fs/promises";
import sharp from "sharp";

const iconSvg = `
<svg width="1024" height="1024" viewBox="0 0 1024 1024" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg" x1="120" y1="80" x2="900" y2="940" gradientUnits="userSpaceOnUse">
      <stop stop-color="#ffbf38"/>
      <stop offset="1" stop-color="#f05d23"/>
    </linearGradient>
    <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="26" stdDeviation="28" flood-color="#000000" flood-opacity="0.22"/>
    </filter>
  </defs>
  <rect x="72" y="72" width="880" height="880" rx="224" fill="url(#bg)"/>
  <g filter="url(#shadow)" fill="none" stroke="#fff8ee" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="624" cy="250" r="72" fill="#fff8ee" stroke="none"/>
    <path d="M454 382L586 334L708 424" stroke-width="64"/>
    <path d="M566 430L476 612L328 700" stroke-width="64"/>
    <path d="M618 454L780 560L848 736" stroke-width="64"/>
    <path d="M530 610L652 792" stroke-width="64"/>
    <path d="M262 338C322 300 370 280 430 278" stroke-width="36" opacity="0.86"/>
    <path d="M214 428C286 388 346 368 432 368" stroke-width="28" opacity="0.62"/>
  </g>
</svg>
`;

await mkdir("build", { recursive: true });

await sharp(Buffer.from(iconSvg))
  .png()
  .resize(1024, 1024)
  .toFile("build/icon.png");

await sharp(Buffer.from(iconSvg)).toFile("build/icon.svg");
