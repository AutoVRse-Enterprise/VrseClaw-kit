'use client';

import { useEffect, useRef } from 'react';
import type { ClaudeEvent } from '@/lib/types';

interface LiveLogProps {
  events: ClaudeEvent[];
  status: string;
}

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString('en-US', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatToolInput(input?: Record<string, unknown>): string {
  if (!input) return '';
  const str = JSON.stringify(input);
  return str.length > 120 ? str.slice(0, 120) + '…' : str;
}

function EventRow({ event }: { event: ClaudeEvent }) {
  const time = formatTime(event.timestamp);

  if (event.type === 'stage_change') {
    return (
      <div className="flex gap-4 py-1">
        <span className="text-on-surface-variant/40 shrink-0 font-label text-xs">{time}</span>
        <span className="text-secondary font-bold font-label text-xs">[STAGE_CHANGE]</span>
        <span className="text-on-surface font-label text-xs">
          {event.content ?? `Stage: ${event.stage}`}
        </span>
      </div>
    );
  }

  if (event.type === 'tool_call') {
    return (
      <div className="flex gap-4 py-0.5">
        <span className="text-on-surface-variant/40 shrink-0 font-label text-xs">{time}</span>
        <span className="text-emerald-400 font-bold font-label text-xs shrink-0">[TOOL_CALL]</span>
        <span className="text-on-surface-variant font-label text-xs break-all">
          <span className="font-semibold text-emerald-300">{event.toolName}</span>
          {event.toolInput && (
            <span className="text-on-surface-variant/60 ml-1">
              ({formatToolInput(event.toolInput)})
            </span>
          )}
        </span>
      </div>
    );
  }

  if (event.type === 'tool_result') {
    const content = event.content ?? '';
    const preview = content.length > 200 ? content.slice(0, 200) + '…' : content;
    return (
      <div className="flex gap-4 py-0.5">
        <span className="text-on-surface-variant/40 shrink-0 font-label text-xs">{time}</span>
        <span className="text-slate-400 font-bold font-label text-xs shrink-0">[TOOL_RESULT]</span>
        <span className="text-on-surface-variant font-label text-xs break-all">{preview}</span>
      </div>
    );
  }

  if (event.type === 'error') {
    return (
      <div className="flex gap-4 py-0.5">
        <span className="text-on-surface-variant/40 shrink-0 font-label text-xs">{time}</span>
        <span className="text-error font-bold font-label text-xs shrink-0">[ERROR]</span>
        <span className="text-error font-label text-xs break-all">{event.content}</span>
      </div>
    );
  }

  if (event.type === 'done') {
    return (
      <div className="flex gap-4 py-1">
        <span className="text-on-surface-variant/40 shrink-0 font-label text-xs">{time}</span>
        <span className="text-emerald-400 font-label text-xs font-bold">
          ✓ {event.content ?? 'Build complete.'}
        </span>
      </div>
    );
  }

  // text — AI thinking/output, shown in italic primary
  const content = event.content ?? '';
  if (!content.trim()) return null;

  return (
    <div className="flex gap-4 py-0.5">
      <span className="text-on-surface-variant/40 shrink-0 font-label text-xs">{time}</span>
      <span className="text-primary font-label text-xs italic whitespace-pre-wrap break-words">
        &ldquo;{content}&rdquo;
      </span>
    </div>
  );
}

export default function LiveLog({ events, status }: LiveLogProps) {
  const bottomRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Auto-scroll: only if near bottom
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const { scrollTop, scrollHeight, clientHeight } = container;
    const isNearBottom = scrollHeight - scrollTop - clientHeight < 120;
    if (isNearBottom) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [events]);

  const isRunning = status === 'running' || status === 'connecting';

  return (
    <div className="flex flex-col h-full bg-surface-container-low rounded-xl border border-white/5 overflow-hidden">

      {/* Terminal header */}
      <div className="flex items-center justify-between px-6 py-3 bg-surface-container-high/50 border-b border-white/5 flex-shrink-0">
        <div className="flex items-center gap-3">
          <span className="material-symbols-outlined text-primary text-[16px]">terminal</span>
          <h3 className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">
            Internal Neural Stream
          </h3>
          {isRunning && (
            <span className="flex items-center gap-1.5 text-primary font-label text-[10px]">
              <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
              Streaming
            </span>
          )}
        </div>
        {/* macOS-style traffic lights */}
        <div className="flex gap-2">
          <div className="h-2.5 w-2.5 rounded-full bg-red-500/40" />
          <div className="h-2.5 w-2.5 rounded-full bg-amber-400/40" />
          <div className="h-2.5 w-2.5 rounded-full bg-emerald-400/40" />
        </div>
      </div>

      {/* Log content */}
      <div
        ref={containerRef}
        className="flex-1 overflow-y-auto p-6 space-y-1 custom-scrollbar"
      >
        {events.length === 0 ? (
          <div className="flex items-center justify-center h-full text-on-surface-variant/40 font-label text-xs">
            {isRunning ? 'Waiting for output…' : 'No log entries.'}
          </div>
        ) : (
          events.map((event, i) => <EventRow key={i} event={event} />)
        )}

        {/* Streaming cursor */}
        {isRunning && (
          <div className="flex gap-4 animate-pulse">
            <span className="text-on-surface-variant/40 font-label text-xs" suppressHydrationWarning>{formatTime(Date.now())}</span>
            <span className="text-primary font-bold">_</span>
          </div>
        )}

        <div ref={bottomRef} />
      </div>
    </div>
  );
}
