'use client';

import { useState } from 'react';
import type { StoryboardModel, ParsedMoment, ParsedChapter } from '@/lib/storyboard-parser';

// ─── Props ──────────────────────────────────────────────────────────────────

interface MomentFlowPreviewProps {
  model: StoryboardModel;
}

// Lifecycle sections we recognise inside a moment body
const LIFECYCLE_HEADINGS: Record<string, string> = {
  '**OnAwake**': 'On awake',
  '**OnStart**': 'On start',
  '**OnRight**': 'On right',
  '**OnWrong**': 'On wrong',
  '**FirstWarning**': 'First warning',
  '**LastWarning**': 'Last warning',
  '**OnEnd**': 'On end',
};

// ─── Component ──────────────────────────────────────────────────────────────

export default function MomentFlowPreview({ model }: MomentFlowPreviewProps) {
  const [openChapters, setOpenChapters] = useState<Set<number>>(
    new Set(model.chapters.map(c => c.index)),
  );

  const toggleChapter = (idx: number) => {
    setOpenChapters(prev => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx); else next.add(idx);
      return next;
    });
  };

  if (model.chapters.length === 0) {
    return (
      <div className="glass-card rounded-xl p-6 text-center text-slate-500 text-xs font-label">
        No chapters parsed. Nothing to preview.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {model.chapters.map(ch => {
        const isOpen = openChapters.has(ch.index);
        return (
          <div key={`${ch.index}-${ch.name}`} className="glass-card rounded-xl overflow-hidden border border-white/5">
            <button
              onClick={() => toggleChapter(ch.index)}
              className="w-full flex items-center gap-2 px-4 py-3 bg-white/[0.02] hover:bg-white/[0.04] transition-colors text-left"
            >
              <span
                className="material-symbols-outlined text-[14px] text-slate-500 transition-transform"
                style={{ transform: isOpen ? 'rotate(90deg)' : 'rotate(0deg)' }}
              >
                chevron_right
              </span>
              <span className="text-[10px] font-label text-primary uppercase tracking-wider shrink-0">
                Chapter {ch.index}
              </span>
              <span className="text-sm font-bold text-white truncate">{ch.name}</span>
              <span className="ml-auto text-[10px] font-mono text-slate-500">
                {ch.moments.length} moment{ch.moments.length === 1 ? '' : 's'}
              </span>
            </button>

            {isOpen && (
              <div className="divide-y divide-white/5">
                {ch.moments.map(m => (
                  <MomentBlock key={`${ch.index}-${m.index}-${m.name}`} chapter={ch} moment={m} />
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ─── Moment Block ───────────────────────────────────────────────────────────

function MomentBlock({ chapter, moment }: { chapter: ParsedChapter; moment: ParsedMoment }) {
  const sections = groupLifecycleSections(moment.rawLines);

  return (
    <div className="px-4 py-3 space-y-2">
      <div className="flex items-baseline gap-2">
        <span className="text-[10px] font-label text-slate-500 uppercase tracking-wider shrink-0">
          Moment {moment.index}
        </span>
        <span className="text-sm text-slate-200 font-medium truncate">{moment.name}</span>
      </div>

      {sections.length === 0 ? (
        <p className="text-[11px] text-slate-600 italic pl-4">(empty)</p>
      ) : (
        sections.map((section, si) => (
          <div key={si} className="pl-4 space-y-1">
            <p className="text-[10px] font-label text-primary-dim uppercase tracking-wider">
              {section.label}
              {section.modifier && <span className="ml-2 text-slate-500 normal-case">{section.modifier}</span>}
            </p>
            <div className="space-y-0.5 pl-3 border-l border-white/5">
              {section.entries.map((entry, ei) => (
                <EntryRow key={ei} entry={entry} ordered={section.ordered} />
              ))}
            </div>
          </div>
        ))
      )}
    </div>
  );
}

// ─── Lifecycle grouping ─────────────────────────────────────────────────────

interface PreviewEntry {
  primary: string;              // prettified main line
  children: string[];            // nested action lines (one level of indent)
}

interface PreviewSection {
  label: string;
  modifier?: string;             // "(in order)" / "(any order)" / "(random)"
  ordered: boolean;
  entries: PreviewEntry[];
}

function groupLifecycleSections(rawLines: string[]): PreviewSection[] {
  const sections: PreviewSection[] = [];
  let current: PreviewSection | null = null;
  let currentEntry: PreviewEntry | null = null;

  for (const rawLine of rawLines) {
    const line = rawLine.trim();
    if (!line) continue;

    // Lifecycle heading like `**OnStart**` or `**OnRight** (InOrder)`
    const lifecycleMatch = line.match(/^\*\*(On\w+|FirstWarning|LastWarning)\*\*(?:\s*\(?\s*(InOrder|Random|AnyOrder)\s*\)?)?/i);
    if (lifecycleMatch) {
      const key = `**${capitalize(lifecycleMatch[1])}**`;
      const label = LIFECYCLE_HEADINGS[key] ?? lifecycleMatch[1];
      const modRaw = lifecycleMatch[2];
      const modifier = modRaw ? formatModifier(modRaw) : undefined;
      const ordered = /inorder/i.test(modRaw ?? '');
      current = { label, modifier, ordered, entries: [] };
      currentEntry = null;
      sections.push(current);
      continue;
    }

    // Bullet content
    if (!current) continue;
    const stripped = line.replace(/^[-*]\s*/, '');
    const indentLevel = rawLine.match(/^\s*/)?.[0].length ?? 0;

    // Nested (child) bullet under the previous entry
    if (indentLevel >= 2 && currentEntry) {
      const pretty = prettifyLine(stripped);
      if (pretty) currentEntry.children.push(pretty);
      continue;
    }

    // Top-level bullet — starts a new entry
    const pretty = prettifyLine(stripped);
    if (!pretty) continue;
    currentEntry = { primary: pretty, children: [] };
    current.entries.push(currentEntry);
  }

  return sections;
}

function capitalize(s: string): string {
  if (!s) return s;
  // Normalize OnXxx / onxxx to OnXxx
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase().replace(/(^on)(\w)/, (_, a, b) => a.charAt(0).toUpperCase() + a.slice(1) + b.toUpperCase());
}

function formatModifier(mod: string): string {
  const lower = mod.toLowerCase();
  if (lower === 'inorder') return '(in order)';
  if (lower === 'random') return '(any order)';
  if (lower === 'anyorder') return '(any order)';
  return `(${mod})`;
}

// ─── Line prettifier ────────────────────────────────────────────────────────
// Converts storyboard action lines into plain English.
// - `Trigger: User grabs AllenKey3mm` → "User grabs AllenKey3mm"
// - `Highlight: ParkButton [label: "Park"]` → "Highlight ParkButton (label: Park)"
// - `Animation ScrewRemove_3mm on BananaScrewBottom` → "Animate ScrewRemove_3mm on BananaScrewBottom"

function prettifyLine(content: string): string | null {
  // Strip trailing modifiers like `[isTrigger]`, `[label: "..."]` — surface them as parenthetical
  const parts = extractTrailingModifiers(content);
  const body = parts.body;
  const mods = parts.modifiers;

  // Trigger lines
  const triggerMatch = body.match(/^Trigger\s*:\s*(.+)$/i);
  if (triggerMatch) {
    return withMods(triggerMatch[1].trim(), mods);
  }

  // VoiceOver
  const voMatch = body.match(/^(?:VoiceOver|VO|Voice\s*Over)\s*:\s*"?(.+?)"?$/i);
  if (voMatch) {
    const text = voMatch[1].length > 100 ? voMatch[1].slice(0, 97) + '…' : voMatch[1];
    return `Say: "${text}"`;
  }

  // Highlight / Unhighlight / Spawn / Despawn / GuidanceArrow / etc. — just humanise the verb
  const verbMatch = body.match(/^(Highlight|Unhighlight|Spawn|Despawn|GuidanceArrow|GrabUnlock|GrabLock|UnlockRotation|LockRotation|HMISwap|Teleport|DisableGrabFor|EnableGrabFor|CameraFade|Haptics|SFX|Timer|Animation)\s*:?\s*(.*)$/i);
  if (verbMatch) {
    const verb = humaniseVerb(verbMatch[1]);
    const rest = verbMatch[2].trim();
    return withMods(rest ? `${verb} ${rest}` : verb, mods);
  }

  // Animation X on Y (no leading colon)
  const animMatch = body.match(/^Animation\s+(.+?)\s+on\s+(.+)$/i);
  if (animMatch) {
    return withMods(`Animate ${animMatch[1]} on ${animMatch[2]}`, mods);
  }

  // Fallback: return as-is
  return withMods(body, mods);
}

function withMods(text: string, mods: string[]): string {
  if (mods.length === 0) return text;
  return `${text} (${mods.join(', ')})`;
}

function extractTrailingModifiers(content: string): { body: string; modifiers: string[] } {
  const modifiers: string[] = [];
  let body = content;
  // Repeatedly strip `[...]` chunks from the end
  while (true) {
    const m = body.match(/\s*\[([^\]]+)\]\s*$/);
    if (!m) break;
    modifiers.unshift(m[1].trim());
    body = body.slice(0, m.index!).trimEnd();
  }
  return { body, modifiers };
}

function humaniseVerb(verb: string): string {
  const map: Record<string, string> = {
    Highlight: 'Highlight',
    Unhighlight: 'Unhighlight',
    Spawn: 'Spawn',
    Despawn: 'Despawn',
    GuidanceArrow: 'Guidance arrow to',
    GrabUnlock: 'Unlock grab on',
    GrabLock: 'Lock grab on',
    UnlockRotation: 'Unlock rotation on',
    LockRotation: 'Lock rotation on',
    HMISwap: 'Swap HMI screen',
    Teleport: 'Teleport to',
    DisableGrabFor: 'Disable grab for',
    EnableGrabFor: 'Enable grab for',
    CameraFade: 'Camera fade',
    Haptics: 'Haptics',
    SFX: 'Play SFX',
    Timer: 'Wait',
    Animation: 'Animate',
  };
  return map[verb] ?? verb;
}

// ─── Row Rendering ──────────────────────────────────────────────────────────

function EntryRow({ entry, ordered }: { entry: PreviewEntry; ordered: boolean }) {
  return (
    <div className="space-y-0.5">
      <p className="text-[11px] text-slate-300 font-mono leading-relaxed">
        <span className="text-slate-600">{ordered ? '→' : '•'}</span> {entry.primary}
      </p>
      {entry.children.map((child, ci) => (
        <p key={ci} className="text-[10px] text-slate-500 font-mono leading-relaxed pl-4">
          <span className="text-slate-700">↳</span> {child}
        </p>
      ))}
    </div>
  );
}
