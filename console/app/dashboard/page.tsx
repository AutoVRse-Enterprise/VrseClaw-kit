import { listBuilds } from '@/server/db/index';
import BuildList from '@/components/build-list';
import type { BuildSummary } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function DashboardPage() {
  let builds: BuildSummary[] = [];
  try {
    builds = await listBuilds(200) as unknown as BuildSummary[];
  } catch {
    // DB may not exist yet on first render
  }

  return (
    <div className="min-h-screen bg-[#050506] relative overflow-hidden">

      {/* Background accent blobs */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute top-0 left-1/4 w-96 h-96 bg-primary/5 rounded-full blur-3xl" />
        <div className="absolute bottom-1/3 right-1/4 w-80 h-80 bg-tertiary/5 rounded-full blur-3xl" />
      </div>

      <div className="relative z-10 p-8 md:p-10">

        {/* ── Page header ── */}
        <div className="mb-10">
          <p className="font-label text-xs text-primary tracking-[0.3em] uppercase mb-3">
            Workspace Intelligence / Build History
          </p>
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h1 className="text-4xl md:text-5xl font-black font-headline tracking-tighter text-white leading-none">
                Build History
              </h1>
              <p className="text-on-surface-variant font-label text-sm mt-3 max-w-xl">
                All VRseClaw pipeline runs — live updates via WebSocket.
              </p>
            </div>

            {/* Stats row */}
            <div className="flex items-center gap-4 flex-shrink-0">
              <div className="flex flex-col items-end">
                <span className="font-label text-[10px] text-on-surface-variant uppercase tracking-widest">
                  Total Builds
                </span>
                <span className="font-headline font-black text-2xl text-white tabular-nums">
                  {builds.length}
                </span>
              </div>
              <div className="w-px h-10 bg-white/5" />
              <div className="flex flex-col items-end">
                <span className="font-label text-[10px] text-on-surface-variant uppercase tracking-widest">
                  Completed
                </span>
                <span className="font-headline font-black text-2xl text-emerald-400 tabular-nums">
                  {builds.filter((b) => b.status === 'completed').length}
                </span>
              </div>
              <div className="w-px h-10 bg-white/5" />
              <div className="flex flex-col items-end">
                <span className="font-label text-[10px] text-on-surface-variant uppercase tracking-widest">
                  Failed
                </span>
                <span className="font-headline font-black text-2xl text-error tabular-nums">
                  {builds.filter((b) => b.status === 'failed').length}
                </span>
              </div>
            </div>
          </div>

          {/* Divider */}
          <div className="mt-8 h-px bg-gradient-to-r from-primary/20 via-white/5 to-transparent" />
        </div>

        {/* ── Build list ── */}
        <BuildList initialBuilds={builds} />

      </div>
    </div>
  );
}
