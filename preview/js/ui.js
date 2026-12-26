/** Icons, progress ring and phase strip. */

const stroke = (body) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const solid = (body) => `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${body}</svg>`;

export const ICONS = {
  calendar: stroke('<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
  sliders: stroke(
    '<path d="M4 6h9M18 6h2M4 12h3M12 12h8M4 18h9M18 18h2"/><circle cx="15.5" cy="6" r="2.2"/><circle cx="9.5" cy="12" r="2.2"/><circle cx="15.5" cy="18" r="2.2"/>',
  ),
  back: stroke('<path d="M15 5l-7 7 7 7"/>'),
  next: stroke('<path d="M9 5l7 7-7 7"/>'),
  home: stroke('<path d="M3.5 11L12 3.5l8.5 7.5"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-5.5h4V20"/>'),
  play: solid('<path d="M8 4.8c0-.8.9-1.3 1.6-.9l10 6.4c.6.4.6 1.3 0 1.7l-10 6.4c-.7.4-1.6-.1-1.6-.9z"/>'),
  pause: solid('<rect x="5.5" y="4.5" width="4.5" height="15" rx="1.5"/><rect x="14" y="4.5" width="4.5" height="15" rx="1.5"/>'),
  stop: solid('<rect x="6" y="6" width="12" height="12" rx="2.5"/>'),
  restart: stroke('<path d="M4.5 12a7.5 7.5 0 1 0 2.3-5.4"/><path d="M4.2 3.8v4.6h4.6"/>'),
  sun: stroke(
    '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/>',
  ),
  moon: stroke('<path d="M19.5 14.6A8 8 0 1 1 9.4 4.5a6.4 6.4 0 0 0 10.1 10.1z"/>'),
  speaker: stroke('<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18.3 6.5a8 8 0 0 1 0 11"/>'),
  download: stroke('<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 20h14"/>'),
  upload: stroke('<path d="M12 20V9M7.5 13.5L12 9l4.5 4.5M5 4h14"/>'),
  toothbrush: `<svg viewBox="0 0 64 64" aria-hidden="true"><g transform="rotate(-35 32 32)">
      <rect x="4" y="34" width="40" height="8" rx="4" fill="currentColor"/>
      <rect x="40" y="31" width="20" height="13" rx="5" fill="currentColor"/>
      <g fill="currentColor" opacity=".85"><rect x="42" y="20" width="3.5" height="11" rx="1.7"/><rect x="47.5" y="20" width="3.5" height="11" rx="1.7"/><rect x="53" y="20" width="3.5" height="11" rx="1.7"/></g>
    </g></svg>`,
  // Phase pictograms
  'phase-chewing': `<svg viewBox="0 0 40 40" aria-hidden="true">
      <path d="M10 10 Q10 6 14.5 6 Q17.5 6 20 8 Q22.5 6 25.5 6 Q30 6 30 10 Q31 17 28 22 L26 32 Q25 35 23.5 32 L21.5 26 Q20 24 18.5 26 L16.5 32 Q15 35 14 32 L12 22 Q9 17 10 10 Z" fill="#fff" stroke="#9fb0c3" stroke-width="2.2" stroke-linejoin="round"/></svg>`,
  'phase-outer': `<svg viewBox="0 0 40 40" aria-hidden="true">
      <ellipse cx="20" cy="20" rx="16" ry="11" fill="#ee8aa0"/>
      <rect x="9" y="15" width="22" height="10" rx="3" fill="#fff" stroke="#9fb0c3" stroke-width="1.5"/>
      <path d="M9 20h22M15 15v10M20 15v10M25 15v10" stroke="#9fb0c3" stroke-width="1.5"/></svg>`,
  'phase-inner': `<svg viewBox="0 0 40 40" aria-hidden="true">
      <path d="M9 8 Q9 32 20 32 Q31 32 31 8" fill="none" stroke="#c3cfdc" stroke-width="7" stroke-linecap="round"/>
      <path d="M20 25V13M16 17l4-4 4 4" fill="none" stroke="#14b8d8" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  star: `<svg viewBox="0 0 100 100" aria-hidden="true">
      <path d="M50 6l12.6 27.4 29.9 3.3-22.3 20.2 6.2 29.4L50 71.3 23.6 86.3l6.2-29.4L7.5 36.7l29.9-3.3z" class="star"/>
      <circle cx="40" cy="47" r="4" class="star-face"/><circle cx="60" cy="47" r="4" class="star-face"/>
      <path d="M40 58q10 9 20 0" class="star-smile"/></svg>`,
  mascot: `<svg viewBox="0 0 100 100" aria-hidden="true">
      <path class="mascot-tooth" d="M30 16c9-6 16-2 20 1 4-3 11-7 20-1 13 9 11 30 5 43-4 9-3 25-11 28-7 3-8-16-14-16s-7 19-14 16c-8-3-7-19-11-28-6-13-8-34 5-43z"/>
      <circle cx="40" cy="42" r="4.5" class="mascot-eye"/><circle cx="60" cy="42" r="4.5" class="mascot-eye"/>
      <circle cx="33" cy="53" r="5" class="mascot-cheek"/><circle cx="67" cy="53" r="5" class="mascot-cheek"/>
      <path d="M41 54q9 9 18 0" class="mascot-smile"/></svg>`,
};

/** Replaces every <span data-icon="name"> with the matching SVG. */
export function injectIcons(root) {
  root.querySelectorAll('[data-icon]').forEach((node) => {
    node.innerHTML = ICONS[node.dataset.icon] || '';
  });
}

const NS = 'http://www.w3.org/2000/svg';

function arcPath(cx, cy, r, fromDeg, toDeg) {
  const point = (deg) => {
    const rad = (deg * Math.PI) / 180;
    return `${(cx + r * Math.cos(rad)).toFixed(2)} ${(cy + r * Math.sin(rad)).toFixed(2)}`;
  };
  const large = toDeg - fromDeg > 180 ? 1 : 0;
  return `M ${point(fromDeg)} A ${r} ${r} 0 ${large} 1 ${point(toDeg)}`;
}

/** Ring split into one segment per phase, each filling up in turn. */
export class Ring {
  constructor(svg, segments) {
    svg.setAttribute('viewBox', '0 0 120 120');
    const gap = 12;
    const span = 360 / segments;
    this.fills = [];
    for (let i = 0; i < segments; i += 1) {
      const from = -90 + i * span + gap / 2;
      const d = arcPath(60, 60, 50, from, from + span - gap);
      const track = document.createElementNS(NS, 'path');
      track.setAttribute('d', d);
      track.setAttribute('class', 'ring-track');
      const fill = document.createElementNS(NS, 'path');
      fill.setAttribute('d', d);
      fill.setAttribute('class', 'ring-fill');
      fill.setAttribute('pathLength', '1');
      svg.append(track, fill);
      this.fills.push(fill);
    }
    this.set(this.fills.map(() => 0));
  }

  set(fractions) {
    fractions.forEach((value, i) => {
      const fill = this.fills[i];
      const v = Math.min(Math.max(value, 0), 1);
      fill.style.strokeDasharray = `${v} 1`;
      fill.style.visibility = v > 0.001 ? 'visible' : 'hidden';
    });
  }
}

/** The three phase pictograms: done, current, to come. */
export class PhaseStrip {
  constructor(list) {
    this.items = [...list.children];
  }

  set(current) {
    this.items.forEach((item, i) => {
      item.classList.toggle('done', current >= 0 && i < current);
      item.classList.toggle('current', i === current);
    });
  }
}

/** Shares a file (iPhone share sheet) or downloads it where sharing files isn't possible. */
export async function shareOrDownload(filename, type, content) {
  const file = new File([content], filename, { type });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return;
    } catch (error) {
      if (error.name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
