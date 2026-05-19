'use client';

import { useState, useEffect } from 'react';
import type { QueueStatus } from '@/app/api/queue/route';

export default function QueueBar() {
  const [queue, setQueue] = useState<QueueStatus | null>(null);

  useEffect(() => {
    function poll() {
      fetch('/api/queue')
        .then((r) => r.json() as Promise<QueueStatus>)
        .then(setQueue)
        .catch(() => {});
    }

    poll();
    const interval = setInterval(poll, 4000);
    return () => clearInterval(interval);
  }, []);

  if (!queue) return null;

  const { queueDepth, activeBuildId, isRunning } = queue;

  if (!isRunning && queueDepth === 0) return null; // idle — don't clutter the header

  return (
    <div className="flex items-center gap-3 text-xs">
      {/* Active build indicator */}
      {isRunning && activeBuildId && (
        <a
          href={`/build/${activeBuildId}`}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-900/40 border border-blue-800/60 text-blue-300 hover:bg-blue-900/60 transition-colors"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-pulse" />
          1 running
        </a>
      )}

      {/* Queue depth */}
      {queueDepth > 0 && (
        <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-800 text-slate-400">
          <svg className="h-3 w-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h7" />
          </svg>
          {queueDepth} queued
        </span>
      )}
    </div>
  );
}
