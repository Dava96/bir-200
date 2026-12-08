import {
  lcdBackground,
  lcdColumnCount,
  lcdInk,
  lcdInverse,
  lcdLegends,
  type NameLCDFrame,
} from './lcdSequence';

export const nameLCDWidth = 528;
export const nameLCDHeight = 128;

const controlsFont = '600 13px "IBM Plex Mono", monospace';
const charFont = '600 25px "IBM Plex Mono", monospace';

export function paintNameLCD(ctx: CanvasRenderingContext2D, frame: NameLCDFrame) {
  const gradient = ctx.createLinearGradient(0, 0, nameLCDWidth, nameLCDHeight);
  gradient.addColorStop(0, lcdBackground[0]);
  gradient.addColorStop(1, lcdBackground[1]);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, nameLCDWidth, nameLCDHeight);

  ctx.fillStyle = '#1b10452a';
  for (let row = 2; row < nameLCDHeight; row += 4) {
    ctx.fillRect(0, row, nameLCDWidth, 1);
  }

  ctx.font = controlsFont;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = lcdInk;
  ctx.fillText(lcdLegends.menu, 16, 18);
  ctx.textAlign = 'right';
  ctx.fillText(lcdLegends.enter, nameLCDWidth - 16, 18);
  ctx.textAlign = 'left';
  ctx.fillText(lcdLegends.char, 30, 112);
  ctx.textAlign = 'center';
  ctx.fillText(lcdLegends.cursor, nameLCDWidth / 2, 112);
  ctx.textAlign = 'right';
  ctx.fillText(lcdLegends.set, nameLCDWidth - 30, 112);

  const cellWidth = 28;
  const lineLeft = (nameLCDWidth - lcdColumnCount * cellWidth) / 2;
  const blockTop = 41;
  const blockHeight = 37;
  const textMidline = 61;

  ctx.font = charFont;
  ctx.textAlign = 'center';
  ctx.fillStyle = lcdInk;
  ctx.fillRect(lineLeft, 81, lcdColumnCount * cellWidth, 2);
  for (let index = 0; index < lcdColumnCount; index++) {
    const left = lineLeft + index * cellWidth;
    const center = left + cellWidth / 2;
    const glyph = frame.text[index] ?? ' ';
    if (index !== frame.cursor) {
      ctx.fillText(glyph, center, textMidline);
      continue;
    }

    ctx.fillRect(left, blockTop, cellWidth, blockHeight);
    ctx.save();
    ctx.beginPath();
    ctx.rect(left, blockTop, cellWidth, blockHeight);
    ctx.clip();
    ctx.fillStyle = lcdInverse;
    if (frame.roll < 1) {
      const offset = frame.direction * blockHeight;
      ctx.fillText(frame.from, center, textMidline - offset * frame.roll);
      ctx.fillText(glyph, center, textMidline + offset * (1 - frame.roll));
    } else {
      ctx.fillText(glyph, center, textMidline);
    }
    ctx.restore();
  }
}
