import type jsPDF from 'jspdf';
import { REPORT_COLORS as C, type ReportBlock, type ReportDoc } from './reportDocument';

/**
 * Lays the report out on A4 pages as plain drawing operations (millimetres, points for type).
 * jsPDF paints them into the downloaded file and the preview paints the very same operations as
 * SVG, so page breaks and wrapping in the preview are exactly those of the PDF.
 */

export type Op =
  | { t: 'rect'; x: number; y: number; w: number; h: number; r?: number; fill?: string; stroke?: string; lw?: number }
  | { t: 'line'; x1: number; y1: number; x2: number; y2: number; color: string; lw: number }
  | { t: 'ellipse'; cx: number; cy: number; rx: number; ry: number; fill: string }
  | { t: 'text'; x: number; y: number; text: string; size: number; color: string; bold?: boolean; align?: 'left' | 'right' | 'center' };

export type ReportPage = Op[];

export interface Measure {
  width(text: string, size: number, bold?: boolean): number;
  split(text: string, size: number, maxWidth: number, bold?: boolean): string[];
}

export const PAGE_W = 210;
export const PAGE_H = 297;
/** One typographic point in millimetres. */
export const PT = 0.3528;

const MX = 20;
const CW = PAGE_W - MX * 2;
const TOP = 18;
const BOTTOM = 274;
const lh = (size: number) => size * PT * 1.35;

export function jsPdfMeasure(doc: jsPDF): Measure {
  const font = (size: number, bold?: boolean) => { doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(size); };
  return {
    width: (text, size, bold) => { font(size, bold); return Number(doc.getTextWidth(text)) || 0; },
    split: (text, size, maxWidth, bold) => { font(size, bold); return (doc.splitTextToSize(text, maxWidth) as string[] | undefined) ?? [text]; },
  };
}

export function layoutReport(doc: ReportDoc, m: Measure): ReportPage[] {
  const pages: ReportPage[] = [[]];
  let ops = pages[0];
  let y = TOP;
  let dry = false;

  const newPage = () => { ops = []; pages.push(ops); y = TOP; };
  /** Breaks the page when `h` more millimetres do not fit. */
  const ensure = (h: number) => { if (!dry && y + h > BOTTOM && y > TOP + 1) newPage(); };
  const text = (x: number, yy: number, t: string, size: number, color: string = C.ink, bold = false, align: 'left' | 'right' | 'center' = 'left') =>
    ops.push({ t: 'text', x, y: yy, text: t, size, color, bold, align });
  const rect = (x: number, yy: number, w: number, h: number, o: { r?: number; fill?: string; stroke?: string; lw?: number }) =>
    ops.push({ t: 'rect', x, y: yy, w, h, ...o });
  const hline = (yy: number) => ops.push({ t: 'line', x1: MX, y1: yy, x2: MX + CW, y2: yy, color: C.line, lw: 0.3 });
  /** Cuts a single line of text to `max` millimetres with an ellipsis. */
  const fit = (t: string, size: number, max: number, bold?: boolean) => {
    if (m.width(t, size, bold) <= max) return t;
    let out = t;
    while (out.length > 1 && m.width(`${out}…`, size, bold) > max) out = out.slice(0, -1);
    return `${out.trimEnd()}…`;
  };

  // ── Header (first page only) ──
  rect(0, 0, PAGE_W, 2.2, { fill: C.accent });
  y = 22;
  const lx = MX + 5; const ly = y + 4;
  ops.push({ t: 'ellipse', cx: lx, cy: ly - 2.5, rx: 2.4, ry: 2.4, fill: C.petalPink });
  ops.push({ t: 'ellipse', cx: lx + 2.5, cy: ly, rx: 2.4, ry: 2.4, fill: C.petalPink });
  ops.push({ t: 'ellipse', cx: lx, cy: ly + 2.5, rx: 2.4, ry: 2.4, fill: C.petalPeach });
  ops.push({ t: 'ellipse', cx: lx - 2.5, cy: ly, rx: 2.4, ry: 2.4, fill: C.petalPeach });
  ops.push({ t: 'ellipse', cx: lx, cy: ly, rx: 1, ry: 1, fill: C.accent });
  text(MX + 13, y + 4.5, doc.brand, 20, C.ink, true);
  text(MX + 13, y + 10.5, doc.tagline, 10, C.muted);
  text(MX + CW, y + 1.5, fit(doc.patient, 11, 80, true), 11, C.ink, true, 'right');
  doc.meta.forEach((line, i) => text(MX + CW, y + 7 + i * 4.6, fit(line, 8.5, 95), 8.5, C.muted, false, 'right'));
  y += Math.max(14, 7 + doc.meta.length * 4.6) + 6;

  // ── Notice for the clinician ──
  {
    const size = 8.5;
    const labelW = m.width(doc.notice.label, size, true);
    const lines = m.split(doc.notice.text, size, CW - 10 - labelW - 2.5);
    const h = lines.length * lh(size) + 7;
    rect(MX, y, CW, h, { r: 2.5, fill: C.noticeBg, stroke: C.noticeBorder, lw: 0.3 });
    text(MX + 5, y + 6.2, doc.notice.label, size, C.noticeLabel, true);
    lines.forEach((l, i) => text(MX + 5 + labelW + 2.5, y + 6.2 + i * lh(size), l, size, C.ink));
    y += h + 8;
  }

  const drawBlock = (b: ReportBlock) => {
    switch (b.kind) {
      case 'tiles': {
        for (let start = 0; start < b.tiles.length; start += 4) {
          const row = b.tiles.slice(start, start + 4);
          const n = row.length; const gap = 3;
          const w = (CW - gap * (n - 1)) / n;
          const h = row.some((t) => t.sub) ? 20 : 16.5;
          ensure(h);
          row.forEach((t, i) => {
            const x = MX + i * (w + gap);
            rect(x, y, w, h, { r: 3, fill: C.surface });
            text(x + 4, y + 5.8, fit(t.label, 8, w - 8), 8, C.muted);
            let size = 14;
            while (size > 9 && m.width(t.value, size, true) > w - 8) size -= 0.5;
            text(x + 4, y + 12.3, fit(t.value, size, w - 8, true), size, C.ink, true);
            if (t.sub) text(x + 4, y + 16.8, fit(t.sub, 7.5, w - 8), 7.5, C.muted);
          });
          y += h + (start + 4 < b.tiles.length ? 3 : 0);
        }
        break;
      }
      case 'bars': {
        const h = 44;
        ensure(h);
        rect(MX, y, CW, h, { r: 3, stroke: C.line, lw: 0.35 });
        const max = Math.max(...b.bars.map((x) => x.value), 1);
        const slot = CW / b.bars.length;
        const bw = Math.min(9, slot * 0.5);
        const base = y + 34;
        b.bars.forEach((bar, i) => {
          const cx = MX + slot * (i + 0.5);
          const bh = Math.max(2, (bar.value / max) * 23);
          rect(cx - bw / 2, base - bh, bw, bh, { r: 1, fill: C.fill[bar.fill] });
          text(cx, base - bh - 1.8, String(bar.value), 8.5, C.ink, true, 'center');
          text(cx, y + 39.5, bar.label, 8, C.muted, false, 'center');
        });
        y += h;
        break;
      }
      case 'days': {
        const gap = 2.4;
        const w = Math.min(12, (CW - gap * (b.days.length - 1)) / b.days.length);
        ensure(12);
        b.days.forEach((d, i) => {
          const x = MX + i * (w + gap);
          rect(x, y, w, 6.5, { r: 1.2, fill: C.fill[d.fill] });
          if (d.mark) ops.push({ t: 'ellipse', cx: x + w / 2, cy: y + 3.25, rx: 0.8, ry: 0.8, fill: '#FFFFFF' });
          text(x + w / 2, y + 10.8, d.label, 8, C.muted, false, 'center');
        });
        y += 12;
        break;
      }
      case 'legend': {
        const size = 8;
        let x = MX; let line = 0;
        ensure(6);
        for (const it of b.items) {
          const w = 5 + m.width(it.label, size) + 5;
          if (x + w > MX + CW && x > MX) { x = MX; line++; }
          rect(x, y + 0.7 + line * 4.6, 3.6, 2.6, { r: 0.6, fill: C.fill[it.fill] });
          text(x + 5, y + 3 + line * 4.6, it.label, size, C.muted);
          x += w;
        }
        if (b.text) {
          if (x + m.width(b.text, size) <= MX + CW) {
            text(x, y + 3 + line * 4.6, b.text, size, C.muted);
          } else {
            if (x > MX) line++;
            const lines = m.split(b.text, size, CW);
            lines.forEach((l, j) => text(MX, y + 3 + (line + j) * 4.6, l, size, C.muted));
            line += lines.length - 1;
          }
        }
        y += 4.5 + line * 4.6;
        break;
      }
      case 'table': {
        const xs = b.widths.reduce<number[]>((acc, w, i) => [...acc, i ? acc[i - 1] + b.widths[i - 1] * CW : MX], []);
        const last = b.columns.length - 1;
        const header = () => {
          b.columns.forEach((c, i) => text(i === last ? MX + CW : xs[i], y + 3.5, c, 8, C.muted, true, i === last ? 'right' : 'left'));
          y += 6;
        };
        ensure(14);
        header();
        for (const row of b.rows) {
          const cells = row.cells.map((c, i) => m.split(c, 9, b.widths[i] * CW - 2.5, i === 0));
          const rh = Math.max(...cells.map((c) => c.length)) * lh(9) + 3.8;
          if (!dry && y + rh > BOTTOM) { newPage(); header(); }
          cells.forEach((lines, i) => {
            const tone = row.tones?.[i];
            lines.forEach((l, j) => text(i === last ? MX + CW : xs[i], y + 5 + j * lh(9), l, 9, tone ? C.tone[tone] : C.ink, i === 0, i === last ? 'right' : 'left'));
          });
          y += rh;
          hline(y);
        }
        break;
      }
      case 'cards': {
        b.cards.forEach((c, ci) => {
          const rightW = c.right ? m.width(c.right, 9, true) + 6 : 0;
          const avail = CW - 10 - rightW;
          const inline = c.detail ? `${c.title} · ${c.detail}` : c.title;
          const titleW = m.width(c.title, 9.5, true);
          const fitsInline = !c.detail || (titleW + m.width(` · ${c.detail}`, 9.5) <= avail);
          const detailLines = c.detail && !fitsInline ? m.split(c.detail, 9, avail) : [];
          const noteLines = (c.notes ?? []).flatMap((n) => m.split(n, 8, CW - 10));
          const h = 6.3 + detailLines.length * lh(9) + noteLines.length * lh(8) + 3.9;
          ensure(h);
          rect(MX, y, CW, h, { r: 3, fill: C.surface });
          text(MX + 5, y + 6.3, fitsInline ? c.title : fit(c.title, 9.5, avail, true), 9.5, C.ink, true);
          if (c.detail && fitsInline) text(MX + 5 + titleW, y + 6.3, inline.slice(c.title.length), 9.5, C.ink);
          if (c.right) text(MX + CW - 5, y + 6.3, c.right, 9, C.tone[c.rightTone ?? 'good'], true, 'right');
          let yy = y + 6.3;
          detailLines.forEach((l) => { yy += lh(9); text(MX + 5, yy, l, 9, C.ink); });
          noteLines.forEach((l) => { yy += lh(8); text(MX + 5, yy, l, 8, C.muted); });
          y += h + (ci < b.cards.length - 1 ? 2.5 : 0);
        });
        break;
      }
      case 'trend': {
        // Shorter on the cover, so everything there fits on one page.
        const h = b.compact ? 32 : 38;
        ensure(h);
        rect(MX, y, CW, h, { r: 3, stroke: C.line, lw: 0.35 });
        const titleW = Math.min(m.width(b.title, 9.5, true), CW * 0.5);
        text(MX + 5, y + 6.3, fit(b.title, 9.5, CW * 0.5, true), 9.5, C.ink, true);
        if (b.aside) text(MX + CW - 5, y + 6.3, fit(b.aside, 8, CW - 14 - titleW), 8, C.muted, false, 'right');

        const left = MX + 13; const right = MX + CW - 13;
        const top = y + (b.compact ? 13.5 : 15); const bottom = y + h - 9;
        const known = [...b.points.map((p) => p.value), b.low, b.high].filter((v): v is number => v != null);
        const lo = Math.min(...known); const hi = Math.max(...known);
        const room = (hi - lo || hi || 1) * 0.1;
        const min = Math.max(0, lo - room); const max = hi + room;
        const yAt = (v: number) => bottom - ((v - min) / (max - min)) * (bottom - top);
        if (b.low != null || b.high != null) {
          const bandTop = yAt(b.high ?? max);
          rect(MX + 4, bandTop, CW - 8, yAt(b.low ?? min) - bandTop, { r: 1, fill: C.band });
        }
        // Placed by date, then moved apart just enough for the labels of close dates not to overlap.
        const gap = 19;
        const first = b.points[0].at; const span = b.points[b.points.length - 1].at - first;
        const xs = b.points.map((p) => (span > 0 ? left + ((p.at - first) / span) * (right - left) : (left + right) / 2));
        for (let i = 1; i < xs.length; i++) xs[i] = Math.max(xs[i], xs[i - 1] + gap);
        xs[xs.length - 1] = Math.min(xs[xs.length - 1], right);
        for (let i = xs.length - 2; i >= 0; i--) xs[i] = Math.min(xs[i], xs[i + 1] - gap);
        b.points.forEach((p, i) => {
          if (i) ops.push({ t: 'line', x1: xs[i - 1], y1: yAt(b.points[i - 1].value), x2: xs[i], y2: yAt(p.value), color: C.fill.strong, lw: 0.6 });
        });
        b.points.forEach((p, i) => {
          ops.push({ t: 'ellipse', cx: xs[i], cy: yAt(p.value), rx: 1.1, ry: 1.1, fill: C.fill.deep });
          text(xs[i], yAt(p.value) - 2.2, p.text, 8.5, C.ink, true, 'center');
          text(xs[i], y + h - 3.2, p.date, 7.5, C.muted, false, 'center');
        });
        y += h;
        break;
      }
      case 'progress': {
        const trackX = MX + 58; const trackW = CW - 58 - 34;
        for (const r of b.rows) {
          ensure(8.5);
          text(MX, y + 5.2, fit(r.label, 9.5, 54, true), 9.5, C.ink, true);
          rect(trackX, y + 3.4, trackW, 1.8, { r: 0.9, fill: C.track });
          const pct = Math.max(0, Math.min(1, r.pct));
          if (pct > 0) rect(trackX, y + 3.4, Math.max(1.8, trackW * pct), 1.8, { r: 0.9, fill: C.fill.strong });
          text(MX + CW, y + 5.2, r.right, 9, C.muted, false, 'right');
          y += 8.5;
          hline(y);
        }
        break;
      }
      case 'list': {
        b.items.forEach((item, i) => {
          const all = m.split(item, 10, CW - 7);
          const lines = b.maxLines && all.length > b.maxLines
            ? [...all.slice(0, b.maxLines - 1), fit(all.slice(b.maxLines - 1).join(' '), 10, CW - 7)]
            : all;
          ensure(lines.length * lh(10) + 1.5);
          text(MX + 1, y + 4, `${i + 1}.`, 10, C.ink);
          lines.forEach((l, j) => text(MX + 6.5, y + 4 + j * lh(10), l, 10, C.ink));
          y += lines.length * lh(10) + 1.8;
        });
        break;
      }
      case 'pairs': {
        for (const r of b.rows) {
          const left = m.split(r.label, 8.5, 40);
          const right = m.split(r.value, 9, CW - 44);
          const rh = Math.max(left.length * lh(8.5), right.length * lh(9)) + 2;
          ensure(rh);
          left.forEach((l, j) => text(MX, y + 3.6 + j * lh(8.5), l, 8.5, C.muted));
          right.forEach((l, j) => text(MX + 44, y + 3.6 + j * lh(9), l, 9, C.ink));
          y += rh;
        }
        break;
      }
      case 'caption': {
        ensure(14);
        text(MX, y + 3.5, b.text, 8.5, C.muted, true);
        y += 5.5;
        break;
      }
      case 'text': {
        const lines = m.split(b.text, 8, CW);
        ensure(lines.length * lh(8));
        lines.forEach((l, j) => text(MX, y + 3 + j * lh(8), l, 8, C.tone[b.tone ?? 'muted']));
        y += lines.length * lh(8) + 0.5;
        break;
      }
    }
  };

  /** Height of a block drawn without page breaks, to keep a title with its first block. */
  const heightOf = (b: ReportBlock) => {
    const saved = { ops, y, dry };
    ops = []; y = 0; dry = true;
    drawBlock(b);
    const h = y;
    ops = saved.ops; y = saved.y; dry = saved.dry;
    return h;
  };

  /** A section with a page of its own keeps to it: when it is too tall, its lists go down to one line per item. */
  const blocksThatFit = ({ blocks, pageBreakAfter }: ReportDoc['sections'][number]) => {
    const height = 9.5 + blocks.reduce((sum, b) => sum + heightOf(b), 0) + 3.5 * (blocks.length - 1);
    return pageBreakAfter && y + height > BOTTOM ? blocks.map((b) => (b.kind === 'list' ? { ...b, maxLines: 1 } : b)) : blocks;
  };

  for (const [index, section] of doc.sections.entries()) {
    const blocks = blocksThatFit(section);
    const first = blocks[0];
    ensure(10 + (first ? (first.kind === 'trend' ? heightOf(first) : Math.min(heightOf(first), 30)) : 0));
    rect(MX, y, 1.2, 5.6, { r: 0.6, fill: C.accent });
    text(MX + 4, y + 4.7, section.title, 12.5, C.ink, true);
    if (section.aside) text(MX + CW, y + 4.5, fit(section.aside, 8, CW - m.width(section.title, 12.5, true) - 10), 8, C.muted, false, 'right');
    y += 9.5;
    blocks.forEach((b, i) => {
      drawBlock(b);
      y += i < blocks.length - 1 ? 3.5 : 0;
    });
    y += 8;
    if (section.pageBreakAfter && index < doc.sections.length - 1) newPage();
  }

  // ── Disclaimer ──
  {
    const lines = m.split(doc.disclaimer, 8, CW - 12);
    const h = lines.length * lh(8) + 8;
    ensure(h);
    rect(MX, y, CW, h, { r: 3, fill: C.surface });
    lines.forEach((l, j) => text(MX + 6, y + 6 + j * lh(8), l, 8, C.muted));
    y += h;
  }

  // ── Footer on every page ──
  const total = pages.length;
  pages.forEach((page, i) => {
    const label = doc.pageLabel(i + 1, total);
    page.push({ t: 'line', x1: MX, y1: 281, x2: MX + CW, y2: 281, color: C.line, lw: 0.3 });
    page.push({ t: 'text', x: MX, y: 286.5, text: fit(doc.footer, 7.5, CW - m.width(label, 7.5) - 8), size: 7.5, color: C.muted });
    page.push({ t: 'text', x: MX + CW, y: 286.5, text: label, size: 7.5, color: C.muted, align: 'right' });
  });

  return pages;
}

export function paintPdf(pdf: jsPDF, pages: ReportPage[]) {
  pages.forEach((ops, i) => {
    if (i > 0) pdf.addPage();
    for (const op of ops) {
      if (op.t === 'rect') {
        if (op.fill) pdf.setFillColor(op.fill);
        if (op.stroke) { pdf.setDrawColor(op.stroke); pdf.setLineWidth(op.lw ?? 0.3); }
        const style = op.fill && op.stroke ? 'FD' : op.stroke ? 'S' : 'F';
        if (op.r) pdf.roundedRect(op.x, op.y, op.w, op.h, op.r, op.r, style);
        else pdf.rect(op.x, op.y, op.w, op.h, style);
      } else if (op.t === 'line') {
        pdf.setDrawColor(op.color); pdf.setLineWidth(op.lw);
        pdf.line(op.x1, op.y1, op.x2, op.y2);
      } else if (op.t === 'ellipse') {
        pdf.setFillColor(op.fill);
        pdf.ellipse(op.cx, op.cy, op.rx, op.ry, 'F');
      } else {
        pdf.setFont('helvetica', op.bold ? 'bold' : 'normal');
        pdf.setFontSize(op.size);
        pdf.setTextColor(op.color);
        pdf.text(op.text, op.x, op.y, op.align && op.align !== 'left' ? { align: op.align } : undefined);
      }
    }
  });
}
