'use client';

import { useState } from 'react';
import { niceTop } from '@/lib/scale';

const HEIGHT = 120;
const number = (value: number) => value.toLocaleString('en-GB');
const dayName = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });

/**
 * One count per day as thin columns. The mouse or the arrow keys pick a day, and its number takes the
 * place of the total; every number is in the page's table as well.
 */
export function DailyChart({
  title,
  points,
}: {
  title: string;
  points: ReadonlyArray<{ day: string; value: number }>;
}) {
  const [picked, setPicked] = useState<number | null>(null);
  const top = niceTop(points.map((p) => p.value));
  const total = points.reduce((sum, p) => sum + p.value, 0);
  const shown = picked === null ? null : points[picked];
  const step = (by: number) =>
    setPicked((now) =>
      Math.min(points.length - 1, Math.max(0, (now ?? points.length - 1 - by) + by)),
    );

  return (
    <figure>
      <figcaption className="text-sm text-muted">{title}</figcaption>
      <p className="mb-3 text-2xl font-extrabold" aria-live="polite">
        {number(shown ? shown.value : total)}{' '}
        <span className="text-xs font-normal text-muted">
          {shown ? dayName(shown.day) : `in ${points.length} days`}
        </span>
      </p>
      <div className="flex gap-2">
        <div
          className="flex flex-col justify-between text-end text-[11px] leading-none text-muted"
          style={{ height: HEIGHT }}
        >
          <span>{number(top)}</span>
          <span>0</span>
        </div>
        <div className="min-w-0 flex-1">
          <div
            role="group"
            aria-label={`${title}, a column for each day. Use the arrow keys.`}
            tabIndex={0}
            className="flex items-end border-y border-border focus-visible:outline-2 focus-visible:outline-primary"
            style={{ height: HEIGHT }}
            onPointerLeave={() => setPicked(null)}
            onBlur={() => setPicked(null)}
            onKeyDown={(event) => {
              if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
              event.preventDefault();
              step(event.key === 'ArrowLeft' ? -1 : 1);
            }}
          >
            {points.map((point, index) => (
              // The whole height of the slot answers to the pointer, not only the column.
              <div
                key={point.day}
                className="flex h-full min-w-0 flex-1 items-end justify-center px-px"
                onPointerEnter={() => setPicked(index)}
              >
                <div
                  className={`w-full max-w-6 rounded-t bg-primary transition-opacity ${picked === null || picked === index ? '' : 'opacity-40'}`}
                  style={{
                    height: point.value === 0 ? 0 : `max(2px, ${(point.value / top) * 100}%)`,
                  }}
                />
              </div>
            ))}
          </div>
          {points.length > 0 ? (
            <div className="mt-1 flex justify-between text-[11px] text-muted">
              <span>{dayName(points[0]!.day)}</span>
              <span>{dayName(points.at(-1)!.day)}</span>
            </div>
          ) : null}
        </div>
      </div>
    </figure>
  );
}
