function svgIcon(paths: string, size = 16): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.75');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = paths;
  return svg;
}

export function iconVolume(size = 16): SVGSVGElement {
  return svgIcon(
    '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>' +
      '<path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>' +
      '<path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path>',
    size,
  );
}

export function iconPlus(size = 16): SVGSVGElement {
  return svgIcon(
    '<line x1="12" y1="5" x2="12" y2="19"></line>' +
      '<line x1="5" y1="12" x2="19" y2="12"></line>',
    size,
  );
}

export function iconPlay(size = 15): SVGSVGElement {
  return svgIcon('<polygon points="6 4 20 12 6 20 6 4"></polygon>', size);
}

export function iconEdit(size = 15): SVGSVGElement {
  return svgIcon(
    '<path d="M17 3a2.83 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"></path>',
    size,
  );
}

export function iconClose(size = 16): SVGSVGElement {
  return svgIcon(
    '<line x1="18" y1="6" x2="6" y2="18"></line>' +
      '<line x1="6" y1="6" x2="18" y2="18"></line>',
    size,
  );
}

export function iconTrash(size = 15): SVGSVGElement {
  return svgIcon(
    '<polyline points="3 6 5 6 21 6"></polyline>' +
      '<path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>',
    size,
  );
}

export function iconSearch(size = 15): SVGSVGElement {
  return svgIcon(
    '<circle cx="11" cy="11" r="8"></circle>' +
      '<line x1="21" y1="21" x2="16.65" y2="16.65"></line>',
    size,
  );
}

export function iconBrandLogo(size = 28): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'brand__logo');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('viewBox', '64 64 384 384');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML =
    '<g transform="rotate(-12 208 256)">' +
    '<rect x="108" y="144" width="170" height="224" rx="24" fill="#EF3340" />' +
    '</g>' +
    '<g transform="rotate(12 304 256)">' +
    '<rect x="234" y="144" width="170" height="224" rx="24" fill="#16A34A" />' +
    '</g>';
  return svg;
}

export function iconCloud(size = 16): SVGSVGElement {
  return svgIcon(
    '<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"></path>',
    size,
  );
}

export function iconRefresh(size = 14): SVGSVGElement {
  return svgIcon(
    '<path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"></path>' +
      '<path d="M3 3v5h5"></path>' +
      '<path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"></path>' +
      '<path d="M16 16h5v5"></path>',
    size,
  );
}

export function iconChevronLeft(size = 15): SVGSVGElement {
  return svgIcon('<polyline points="15 18 9 12 15 6"></polyline>', size);
}

export function iconChevronRight(size = 15): SVGSVGElement {
  return svgIcon('<polyline points="9 18 15 12 9 6"></polyline>', size);
}

export function iconBarChart(size = 16): SVGSVGElement {
  return svgIcon(
    '<line x1="18" y1="20" x2="18" y2="10"></line>' +
      '<line x1="12" y1="20" x2="12" y2="4"></line>' +
      '<line x1="6" y1="20" x2="6" y2="14"></line>',
    size,
  );
}

export function iconEye(size = 16): SVGSVGElement {
  return svgIcon(
    '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"></path>' +
      '<circle cx="12" cy="12" r="3"></circle>',
    size,
  );
}

export function iconEyeOff(size = 20): SVGSVGElement {
  return svgIcon(
    '<path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"></path>' +
      '<path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"></path>' +
      '<path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"></path>' +
      '<line x1="2" y1="2" x2="22" y2="22"></line>',
    size,
  );
}

export function iconHeadphones(size = 15): SVGSVGElement {
  return svgIcon(
    '<path d="M3 18v-6a9 9 0 0 1 18 0v6"></path>' +
      '<path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"></path>',
    size,
  );
}
