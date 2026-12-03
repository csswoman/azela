'use client';

import React from 'react';
import { PAGE_H, PAGE_W, PT, type ReportPage } from '@/lib/reports/reportLayout';

const FONT = 'Helvetica, Arial, sans-serif';
const ANCHOR = { left: 'start', right: 'end', center: 'middle' } as const;

/** Paints the same A4 drawing operations as the PDF, as SVG. */
function PageSvg({ ops, label }: { ops: ReportPage; label: string }) {
  return (
    <svg viewBox={`0 0 ${PAGE_W} ${PAGE_H}`} role="img" aria-label={label} className="block w-full h-auto bg-white">
      {ops.map((op, i) => {
        switch (op.t) {
          case 'rect':
            return <rect key={i} x={op.x} y={op.y} width={op.w} height={op.h} rx={op.r} ry={op.r}
              fill={op.fill ?? 'none'} stroke={op.stroke} strokeWidth={op.stroke ? op.lw ?? 0.3 : undefined} />;
          case 'line':
            return <line key={i} x1={op.x1} y1={op.y1} x2={op.x2} y2={op.y2} stroke={op.color} strokeWidth={op.lw} />;
          case 'ellipse':
            return <ellipse key={i} cx={op.cx} cy={op.cy} rx={op.rx} ry={op.ry} fill={op.fill} />;
          case 'text':
            return (
              <text key={i} x={op.x} y={op.y} fill={op.color} fontSize={op.size * PT} fontFamily={FONT}
                fontWeight={op.bold ? 700 : 400} textAnchor={ANCHOR[op.align ?? 'left']} style={{ whiteSpace: 'pre' }}>
                {op.text}
              </text>
            );
        }
      })}
    </svg>
  );
}

export function ReportPreview({ pages, pageLabel }: { pages: ReportPage[]; pageLabel: (i: number, n: number) => string }) {
  return (
    <div className="flex flex-col items-center gap-6">
      {pages.map((ops, i) => (
        <div key={i} className="w-full max-w-[820px] rounded-sm overflow-hidden shadow-[0_8px_30px_rgba(42,26,34,0.12)] dark:shadow-black/50">
          <PageSvg ops={ops} label={pageLabel(i + 1, pages.length)} />
        </div>
      ))}
    </div>
  );
}
