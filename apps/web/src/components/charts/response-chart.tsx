import type { ResponseBucketDto } from '@vigil/shared';
import { type PointerEvent, useId, useMemo, useState } from 'react';
import { cn } from '../../lib/cn';
import { formatMs } from '../../lib/format';
import { formatDateTime, formatShortTime } from '../../lib/time';
import { useElementWidth } from '../../lib/use-element-width';
import { failureRuns } from './failure-runs';
import { linear, nearestIndex, niceCeil } from './scale';

const HEIGHT = 220;
const PAD = { top: 16, right: 12, bottom: 26, left: 52 };
const DAY_MS = 86_400_000;
const MIN_FAILURE_WIDTH = 4;

const toMs = (iso: string) => new Date(iso).getTime();

function formatSpan({ from, to }: ResponseBucketDto): string {
  const end = formatShortTime(to);
  return formatShortTime(from) === end ? formatDateTime(from) : `${formatDateTime(from)} – ${end}`;
}

// Drawn for a dark card. The time axis starts at the first point, not at the start of the
// selected range, so a monitor created ten minutes ago fills the chart instead of a sliver.
export function ResponseChart({ buckets }: { buckets: ResponseBucketDto[] }) {
  const [containerRef, width] = useElementWidth<HTMLDivElement>();
  const [hovered, setHovered] = useState<number | null>(null);
  const gradientId = useId();

  const chart = useMemo(() => {
    const first = buckets[0];
    const latest = buckets.at(-1);
    if (width === 0 || !first || !latest) return null;

    const start = toMs(first.from);
    const end = Math.max(Date.now(), toMs(latest.to));
    const maxMs = niceCeil(Math.max(...buckets.map((b) => b.p95Ms ?? 0)) * 1.1);
    const formatTick = (ms: number) => {
      const iso = new Date(ms).toISOString();
      return end - start < DAY_MS ? formatShortTime(iso) : formatDateTime(iso);
    };

    const x = linear([start, end], [PAD.left, width - PAD.right]);
    const y = linear([0, maxMs], [HEIGHT - PAD.bottom, PAD.top]);
    const xs = buckets.map((b) => x((toMs(b.from) + toMs(b.to)) / 2));
    const baseline = y(0);

    // A bucket without successful checks breaks the line
    const segments: Array<Array<{ x: number; median: number; p95: number }>> = [];
    let segment: (typeof segments)[number] | null = null;
    buckets.forEach(({ medianMs, p95Ms }, i) => {
      if (medianMs === null || p95Ms === null) {
        segment = null;
        return;
      }
      if (!segment) {
        segment = [];
        segments.push(segment);
      }
      segment.push({ x: xs[i] as number, median: y(medianMs), p95: y(p95Ms) });
    });

    const path = (points: Array<[number, number]>) =>
      `M${points.map((p) => p.join(',')).join('L')}`;
    const line = segments.map((s) => path(s.map((p) => [p.x, p.median]))).join('');
    const area = segments
      .map((s) => {
        const left = s[0]?.x ?? 0;
        const right = s.at(-1)?.x ?? 0;
        return `${path([...s.map((p): [number, number] => [p.x, p.median]), [right, baseline], [left, baseline]])}Z`;
      })
      .join('');
    const spread = segments
      .map((s) => {
        const top = s.map((p): [number, number] => [p.x, p.p95]);
        const bottom = s.map((p): [number, number] => [p.x, p.median]).reverse();
        return `${path([...top, ...bottom])}Z`;
      })
      .join('');

    const failures = failureRuns(buckets).map(([from, to]) => {
      const left = x(toMs((buckets[from] as ResponseBucketDto).from));
      const right = x(toMs((buckets[to] as ResponseBucketDto).to));
      const runWidth = Math.max(right - left, MIN_FAILURE_WIDTH);
      return { x: (left + right - runWidth) / 2, width: runWidth };
    });

    return {
      x,
      y,
      xs,
      line,
      area,
      spread,
      failures,
      baseline,
      formatTick,
      ticks: [0, maxMs / 2, maxMs],
      timeTicks: [start, (start + end) / 2, end],
    };
  }, [buckets, width]);

  const totals = useMemo(
    () => ({
      checks: buckets.reduce((sum, b) => sum + b.checks, 0),
      failed: buckets.reduce((sum, b) => sum + b.failed, 0),
    }),
    [buckets],
  );

  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    if (!chart) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    setHovered(nearestIndex(chart.xs, event.clientX - bounds.left));
  };

  const hoveredBucket = hovered !== null ? buckets[hovered] : undefined;
  const hoveredX = hovered !== null ? chart?.xs[hovered] : undefined;

  return (
    <div ref={containerRef} className="relative w-full" style={{ height: HEIGHT }}>
      {buckets.length === 0 ? (
        <div className="grid h-full place-items-center text-sm text-white/50">
          За этот период проверок ещё не было
        </div>
      ) : (
        chart && (
          <svg
            width={width}
            height={HEIGHT}
            className="touch-pan-y overflow-visible"
            onPointerMove={onPointerMove}
            onPointerLeave={() => setHovered(null)}
            role="img"
            aria-label={`График времени ответа, проверок: ${totals.checks}, неудачных: ${totals.failed}`}
          >
            <defs>
              <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="#cbef5b" stopOpacity={0.2} />
                <stop offset="100%" stopColor="#cbef5b" stopOpacity={0} />
              </linearGradient>
            </defs>

            {chart.ticks.map((tick) => (
              <g key={tick}>
                <line
                  x1={PAD.left}
                  x2={width - PAD.right}
                  y1={chart.y(tick)}
                  y2={chart.y(tick)}
                  stroke="rgb(255 255 255 / 0.1)"
                  strokeDasharray={tick === 0 ? undefined : '3 5'}
                />
                <text
                  x={PAD.left - 10}
                  y={chart.y(tick)}
                  dy="0.32em"
                  textAnchor="end"
                  className="fill-white/45 text-[11px] tabular"
                >
                  {formatMs(tick)}
                </text>
              </g>
            ))}

            {chart.timeTicks.map((tick, i) => (
              <text
                key={tick}
                x={chart.x(tick)}
                y={HEIGHT - 6}
                textAnchor={i === 0 ? 'start' : i === 2 ? 'end' : 'middle'}
                className="fill-white/45 text-[11px] tabular"
              >
                {i === 2 ? 'сейчас' : chart.formatTick(tick)}
              </text>
            ))}

            {chart.failures.map((run) => (
              <g key={run.x} fill="#f06446">
                <rect
                  x={run.x}
                  y={PAD.top}
                  width={run.width}
                  height={chart.baseline - PAD.top}
                  opacity={0.18}
                />
                <rect x={run.x} y={chart.baseline - 4} width={run.width} height={4} rx={2} />
              </g>
            ))}

            <path d={chart.area} fill={`url(#${gradientId})`} />
            <path d={chart.spread} fill="#cbef5b" fillOpacity={0.45} />
            <path
              d={chart.line}
              fill="none"
              stroke="#cbef5b"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {hoveredBucket && hoveredX !== undefined && (
              <g pointerEvents="none">
                <line
                  x1={hoveredX}
                  x2={hoveredX}
                  y1={PAD.top}
                  y2={chart.baseline}
                  stroke="rgb(255 255 255 / 0.25)"
                />
                {hoveredBucket.medianMs !== null && (
                  <circle
                    cx={hoveredX}
                    cy={chart.y(hoveredBucket.medianMs)}
                    r={6}
                    fill="#cbef5b"
                    stroke="#161616"
                    strokeWidth={3}
                  />
                )}
              </g>
            )}
          </svg>
        )
      )}

      {hoveredBucket && hoveredX !== undefined && (
        <div
          className={cn(
            'pointer-events-none absolute top-0 z-10 rounded-2xl bg-lime px-3.5 py-2 text-xs whitespace-nowrap text-on-color shadow-xl tabular',
            hoveredX > width / 2 ? '-translate-x-[calc(100%+14px)]' : 'translate-x-3.5',
          )}
          style={{ left: hoveredX }}
        >
          <div className="opacity-70">{formatSpan(hoveredBucket)}</div>
          {hoveredBucket.medianMs !== null && (
            <div className="mt-0.5 font-semibold">
              {formatMs(hoveredBucket.medianMs)}
              {hoveredBucket.checks > 1 && ` · p95 ${formatMs(hoveredBucket.p95Ms)}`}
            </div>
          )}
          {hoveredBucket.failed > 0 && (
            <div className="mt-0.5 font-semibold">
              {hoveredBucket.checks === 1
                ? 'Проверка не прошла'
                : `Сбоев: ${hoveredBucket.failed} из ${hoveredBucket.checks}`}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
