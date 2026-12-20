/**
 * Pure client-side card canvas and vector SVG rendering engine.
 * Generates standalone SVG and raster Canvas blobs without cloud dependencies.
 */

import { ShareCardConfig, ShareCardData, ShareCardTheme, CARD_DIMENSIONS } from '@/types/share.types';
import { HONESTY_DISCLAIMER } from '@/lib/constants';

interface SVGThemePalette {
  bg: string;
  cardBg: string;
  border: string;
  accent: string;
  textPrimary: string;
  textSecondary: string;
}

const SVG_THEMES: Record<ShareCardTheme, SVGThemePalette> = {
  midnight: { bg: '#09090b', cardBg: '#18181b', border: '#27272a', accent: '#10b981', textPrimary: '#fafafa', textSecondary: '#a1a1aa' },
  emerald: { bg: '#022c1c', cardBg: '#064e3b', border: '#047857', accent: '#34d399', textPrimary: '#ecfdf5', textSecondary: '#a7f3d0' },
  amber: { bg: '#251404', cardBg: '#451a03', border: '#78350f', accent: '#fbbf24', textPrimary: '#fffbeb', textSecondary: '#fde68a' },
  monochrome: { bg: '#000000', cardBg: '#121212', border: '#27272a', accent: '#ffffff', textPrimary: '#ffffff', textSecondary: '#a1a1aa' },
};

const CURRENCY_REGEX = /[$€£₹¥]\s?\d[\d,.]*(?:\s?[kKmMbB])?/g;
const HAS_CURRENCY_SYMBOL = /[$€£₹¥]/;
const SHORT_DISCLAIMER = /a reflection tool, not a prediction engine/i.test(HONESTY_DISCLAIMER)
  ? 'A reflection tool, not a prediction engine.'
  : HONESTY_DISCLAIMER;

function escapeXml(unsafe: string): string {
  return unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function truncateText(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  const sliced = text.slice(0, Math.max(0, maxLen - 1));
  const lastSpace = sliced.lastIndexOf(' ');
  const cut = lastSpace > maxLen * 0.5 ? sliced.slice(0, lastSpace) : sliced;
  return `${cut.trimEnd()}…`;
}

function wrapTwoLines(text: string, lineMax: number): [string, string] {
  if (text.length <= lineMax) return [text, ''];
  const breakIdx = text.lastIndexOf(' ', lineMax);
  const splitAt = breakIdx > lineMax * 0.4 ? breakIdx : lineMax;
  return [text.slice(0, splitAt).trimEnd(), truncateText(text.slice(splitAt).trimStart(), lineMax)];
}

function redactFreeText(text: string, maskFinances: boolean): string {
  return maskFinances ? text.replace(CURRENCY_REGEX, '••••••') : text;
}

/**
 * Serializes card simulation data into clean vector SVG markup.
 */
export function renderCardToSVG(data: ShareCardData, config: ShareCardConfig): string {
  const { width, height } = CARD_DIMENSIONS[config.aspectRatio] || CARD_DIMENSIONS.square;
  const theme = SVG_THEMES[config.theme] || SVG_THEMES.midnight;
  const { privacy, personaMode } = config;
  const isLandscape = config.aspectRatio === 'landscape';

  const padX = 70;
  const innerW = width - padX * 2;
  const headerY = isLandscape ? 50 : 75;
  const goalY = isLandscape ? 128 : 185;
  const personaY = isLandscape ? 188 : 275;
  const personaH = isLandscape ? 132 : 230;
  const quoteY = isLandscape ? 338 : 550;
  const quoteH = isLandscape ? 54 : 75;
  const habitsLabelY = isLandscape ? 420 : 660;
  const habitsGridY = isLandscape ? 434 : 690;
  const habitCardH = isLandscape ? 50 : 70;
  const habitRowStep = isLandscape ? 58 : 85;
  const anxietiesY = isLandscape ? 574 : 890;
  const footerY = isLandscape ? height - 42 : height - 70;

  const formatValue = (val: string | number, isFin?: boolean): string => {
    const str = String(val);
    if (privacy.maskFinances && (isFin || HAS_CURRENCY_SYMBOL.test(str))) return '••••••';
    return escapeXml(str);
  };

  const showImproved = personaMode === 'split' || personaMode === 'improved';
  const showCurrent = (personaMode === 'split' || personaMode === 'current') && !!data.currentHeadline;
  const personaColGap = 30;
  const personaBoxW = showImproved && showCurrent ? (innerW - personaColGap) / 2 : innerW;
  const habitColGap = 30;
  const habitBoxW = (innerW - habitColGap) / 2;
  const headlineLineMax = showImproved && showCurrent ? 34 : 70;

  let habitsXml = '';
  if (privacy.includeHabits && data.habits && data.habits.length > 0) {
    const habitItems = data.habits.slice(0, 4).map((h, i) => {
      const x = padX + (i % 2) * (habitBoxW + habitColGap);
      const y = habitsGridY + Math.floor(i / 2) * habitRowStep;
      const textY = Math.round(habitCardH * 0.62);
      const baselineStr = formatValue(h.baseline, h.isFinancial);
      const targetStr = formatValue(h.target, h.isFinancial);
      return `
        <g transform="translate(${x}, ${y})">
          <rect width="${habitBoxW}" height="${habitCardH}" rx="12" fill="${theme.cardBg}" stroke="${theme.border}" stroke-width="1.5" />
          <text x="24" y="${textY}" font-family="system-ui, sans-serif" font-size="${isLandscape ? 16 : 19}" fill="${theme.textSecondary}">${escapeXml(truncateText(h.label, 22))}</text>
          <text x="${habitBoxW - 24}" y="${textY}" text-anchor="end" font-family="monospace, monospace" font-size="${isLandscape ? 16 : 19}" fill="${theme.accent}" font-weight="bold">
            <tspan fill="${theme.textSecondary}" font-weight="normal">${baselineStr} → </tspan>${targetStr}
          </text>
        </g>`;
    }).join('');
    habitsXml = `<text x="${padX}" y="${habitsLabelY}" font-family="system-ui, sans-serif" font-size="14" font-weight="bold" letter-spacing="1.5" fill="${theme.textSecondary}">KEY HABIT LEVERS</text>${habitItems}`;
  }

  let quoteXml = '';
  if (privacy.includeLetterQuote && data.improvedQuote) {
    const safeQuote = redactFreeText(data.improvedQuote, privacy.maskFinances);
    quoteXml = `
      <g transform="translate(${padX}, ${quoteY})">
        <rect width="${innerW}" height="${quoteH}" rx="14" fill="#ffffff" fill-opacity="0.03" stroke="${theme.border}" stroke-width="1" />
        <text x="30" y="${Math.round(quoteH * 0.6)}" font-family="system-ui, sans-serif" font-size="${isLandscape ? 17 : 19}" font-style="italic" fill="${theme.textPrimary}">
          &ldquo;${escapeXml(truncateText(safeQuote, isLandscape ? 88 : 78))}&rdquo;
        </text>
      </g>`;
  }

  let anxietiesXml = '';
  if (!privacy.maskAnxieties && data.anxieties && data.anxieties.length > 0) {
    const text = truncateText(redactFreeText(data.anxieties.join(', '), privacy.maskFinances), 85);
    anxietiesXml = `
      <g transform="translate(${padX}, ${anxietiesY})">
        <text x="0" y="0" font-family="system-ui, sans-serif" font-size="13" font-weight="bold" letter-spacing="1.2" fill="${theme.textSecondary}">PRIVATE ANXIETIES REFLECTED</text>
        <text x="0" y="22" font-family="system-ui, sans-serif" font-size="16" font-style="italic" fill="${theme.textPrimary}">${escapeXml(text)}</text>
      </g>`;
  }

  let alignmentBadgeXml = '';
  if (privacy.includeAlignmentScore && data.alignmentScore !== undefined) {
    alignmentBadgeXml = `
      <g transform="translate(${width - 240}, ${headerY - 5})">
        <rect width="170" height="42" rx="21" fill="${theme.cardBg}" stroke="${theme.accent}" stroke-width="1.5" />
        <circle cx="28" cy="21" r="5" fill="${theme.accent}" />
        <text x="45" y="27" font-family="system-ui, sans-serif" font-size="17" font-weight="bold" fill="${theme.textPrimary}">${data.alignmentScore}% Aligned</text>
      </g>`;
  }

  const [impL1, impL2] = wrapTwoLines(redactFreeText(data.improvedHeadline, privacy.maskFinances), headlineLineMax);
  const [curL1, curL2] = wrapTwoLines(redactFreeText(data.currentHeadline || '', privacy.maskFinances), headlineLineMax);
  const safeGoal = truncateText(redactFreeText(data.primaryGoal, privacy.maskFinances), 55);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
  <defs>
    <radialGradient id="glow" cx="80%" cy="10%" r="50%">
      <stop offset="0%" stop-color="${theme.accent}" stop-opacity="0.15" />
      <stop offset="100%" stop-color="${theme.bg}" stop-opacity="0" />
    </radialGradient>
  </defs>
  <rect width="${width}" height="${height}" fill="${theme.bg}" />
  <rect width="${width}" height="${height}" fill="url(#glow)" />
  <rect x="25" y="25" width="${width - 50}" height="${height - 50}" rx="30" fill="none" stroke="${theme.border}" stroke-width="2" />
  <g transform="translate(${padX}, ${headerY})">
    <text x="0" y="24" font-family="system-ui, sans-serif" font-size="24" font-weight="800" letter-spacing="4" fill="${theme.textPrimary}">FUTURE YOU</text>
    <text x="0" y="48" font-family="system-ui, sans-serif" font-size="14" letter-spacing="1.5" fill="${theme.textSecondary}">5-YEAR TRAJECTORY SIMULATION</text>
  </g>
  ${alignmentBadgeXml}
  <g transform="translate(${padX}, ${goalY})">
    <text x="0" y="0" font-family="system-ui, sans-serif" font-size="14" font-weight="bold" letter-spacing="2" fill="${theme.textSecondary}">TARGET TRAJECTORY</text>
    <text x="0" y="34" font-family="system-ui, sans-serif" font-size="${isLandscape ? 25 : 28}" font-weight="bold" fill="${theme.textPrimary}">${escapeXml(safeGoal)}</text>
  </g>
  ${showImproved ? `
  <g transform="translate(${padX}, ${personaY})">
    <rect width="${personaBoxW}" height="${personaH}" rx="18" fill="${theme.cardBg}" stroke="${theme.border}" stroke-width="1.5" />
    <text x="30" y="38" font-family="system-ui, sans-serif" font-size="15" font-weight="bold" fill="${theme.accent}">IMPROVED PATH (YEAR 5)</text>
    <text x="30" y="76" font-family="system-ui, sans-serif" font-size="${isLandscape ? 19 : 21}" font-weight="600" fill="${theme.textPrimary}">
      <tspan x="30" dy="0">${escapeXml(impL1)}</tspan>
      ${impL2 ? `<tspan x="30" dy="28">${escapeXml(impL2)}</tspan>` : ''}
    </text>
  </g>` : ''}
  ${showCurrent ? `
  <g transform="translate(${showImproved ? padX + personaBoxW + personaColGap : padX}, ${personaY})">
    <rect width="${personaBoxW}" height="${personaH}" rx="18" fill="${theme.cardBg}" stroke="${theme.border}" stroke-width="1.5" />
    <text x="30" y="38" font-family="system-ui, sans-serif" font-size="15" font-weight="bold" fill="#f59e0b">CURRENT PATH (YEAR 5)</text>
    <text x="30" y="76" font-family="system-ui, sans-serif" font-size="${isLandscape ? 19 : 21}" font-weight="600" fill="${theme.textSecondary}">
      <tspan x="30" dy="0">${escapeXml(curL1)}</tspan>
      ${curL2 ? `<tspan x="30" dy="28">${escapeXml(curL2)}</tspan>` : ''}
    </text>
  </g>` : ''}
  ${quoteXml}
  ${habitsXml}
  ${anxietiesXml}
  <g transform="translate(${padX}, ${footerY})">
    <text x="0" y="0" font-family="system-ui, sans-serif" font-size="15" fill="${theme.textSecondary}">futureyou.app</text>
    <text x="${innerW}" y="0" text-anchor="end" font-family="system-ui, sans-serif" font-size="13" font-style="italic" fill="${theme.textSecondary}">${escapeXml(SHORT_DISCLAIMER)}</text>
  </g>
</svg>`;
}

/**
 * Converts raw SVG markup into a URL-encoded UTF-8 SVG data URI.
 */
export function svgToDataUri(svgString: string): string {
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgString);
}

/**
 * Asynchronously renders vector SVG markup to an HTML5 Canvas.
 */
export function renderCardToCanvas(data: ShareCardData, config: ShareCardConfig): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    try {
      const { width, height } = CARD_DIMENSIONS[config.aspectRatio] || CARD_DIMENSIONS.square;
      const dataUri = svgToDataUri(renderCardToSVG(data, config));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Failed to acquire 2D canvas rendering context'));
        return;
      }
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas);
      };
      img.onerror = (err) => reject(new Error(`Failed to load SVG into image: ${String(err)}`));
      img.src = dataUri;
    } catch (error) {
      reject(error);
    }
  });
}

/**
 * Exports the card as an image Blob formatted as either 'image/svg+xml' or 'image/png'.
 */
export async function exportCardBlob(data: ShareCardData, config: ShareCardConfig): Promise<Blob> {
  const svgString = renderCardToSVG(data, config);
  if (config.format === 'svg') {
    return new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  }
  const canvas = await renderCardToCanvas(data, config);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Canvas rasterization failed to produce PNG blob'));
    }, 'image/png');
  });
}
