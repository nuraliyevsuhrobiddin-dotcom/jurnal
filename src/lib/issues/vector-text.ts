import fontkit from '@pdf-lib/fontkit';
import { readFileSync } from 'node:fs';
import path from 'node:path';

// Cover text is drawn as glyph outlines from the journal's own fonts, so a cover
// looks identical in browsers, in PDFs and when rasterised on a server that has
// no fonts installed (an SVG <text> element would fall back to whatever exists).

export type CoverFont = 'serif' | 'serifBold' | 'serifItalic' | 'sans' | 'sansBold';

const files: Record<CoverFont, string> = {
  serif: 'NotoSerif-Regular.ttf',
  serifBold: 'NotoSerif-Bold.ttf',
  serifItalic: 'NotoSerif-Italic.ttf',
  sans: 'NotoSans-Regular.ttf',
  sansBold: 'NotoSans-Bold.ttf',
};

type Font = ReturnType<typeof fontkit.create>;
const loaded = new Map<CoverFont, Font>();
function font(name: CoverFont): Font {
  let value = loaded.get(name);
  if (!value) {
    value = fontkit.create(readFileSync(path.join(process.cwd(), 'public/fonts', files[name])));
    loaded.set(name, value);
  }
  return value;
}

export interface TextStyle { font: CoverFont; size: number; tracking?: number }

/** Width in px, including tracking between glyphs. */
export function measure(text: string, style: TextStyle) {
  if (!text) return 0;
  const run = font(style.font).layout(text);
  const scale = style.size / font(style.font).unitsPerEm;
  return run.advanceWidth * scale + (style.tracking || 0) * Math.max(0, run.glyphs.length - 1);
}

/** Largest size up to `max` (not below `min`) at which the text fits `width`. */
export function fitSize(text: string, style: TextStyle, width: number, min = 8) {
  const atOne = measure(text, { ...style, size: 1, tracking: 0 });
  const tracking = (style.tracking || 0) * Math.max(0, [...text].length - 1);
  return Math.max(min, Math.min(style.size, (width - tracking) / Math.max(atOne, 0.001)));
}

/** Greedy word wrap; a single overlong word stays on its own line. */
export function wrap(text: string, style: TextStyle, width: number) {
  const lines: string[] = [];
  let line = '';
  for (const word of text.replace(/\s+/g, ' ').trim().split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (!line || measure(next, style) <= width) line = next;
    else { lines.push(line); line = word; }
  }
  if (line) lines.push(line);
  return lines;
}

const n = (value: number) => (Math.round(value * 10) / 10).toString();

/** SVG path data for one line of text with its baseline at y. */
export function textPathData(text: string, x: number, y: number, style: TextStyle, anchor: 'start' | 'middle' | 'end' = 'start') {
  if (!text) return '';
  const face = font(style.font);
  const scale = style.size / face.unitsPerEm;
  const width = measure(text, style);
  let cursor = anchor === 'middle' ? x - width / 2 : anchor === 'end' ? x - width : x;
  const run = face.layout(text);
  let d = '';
  run.glyphs.forEach((glyph, index) => {
    const position = run.positions[index];
    const ox = cursor + position.xOffset * scale, oy = y - position.yOffset * scale;
    const X = (value: number) => n(ox + value * scale), Y = (value: number) => n(oy - value * scale);
    // fontkit's typings omit Path.commands, which it provides at runtime.
    const { commands } = glyph.path as unknown as { commands: { command: string; args: number[] }[] };
    for (const { command, args } of commands) {
      if (command === 'moveTo') d += `M${X(args[0])} ${Y(args[1])}`;
      else if (command === 'lineTo') d += `L${X(args[0])} ${Y(args[1])}`;
      else if (command === 'quadraticCurveTo') d += `Q${X(args[0])} ${Y(args[1])} ${X(args[2])} ${Y(args[3])}`;
      else if (command === 'bezierCurveTo') d += `C${X(args[0])} ${Y(args[1])} ${X(args[2])} ${Y(args[3])} ${X(args[4])} ${Y(args[5])}`;
      else if (command === 'closePath') d += 'Z';
    }
    cursor += position.xAdvance * scale + (style.tracking || 0);
  });
  return d;
}

/** A filled <path> element for one line of text. */
export function text(value: string, x: number, y: number, style: TextStyle, fill: string, anchor: 'start' | 'middle' | 'end' = 'start', opacity?: number) {
  const d = textPathData(value, x, y, style, anchor);
  return d ? `<path d="${d}" fill="${fill}"${opacity === undefined ? '' : ` fill-opacity="${opacity}"`}/>` : '';
}
