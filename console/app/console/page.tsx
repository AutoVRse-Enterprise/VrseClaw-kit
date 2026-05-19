import Link from 'next/link';

export default function ConsoleChooserPage() {
  return (
    <div className="min-h-screen bg-[#050506] text-white relative overflow-hidden">

      {/* Background accent blobs — mirrors the brand aesthetic from the landing page */}
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute top-1/4 left-1/4 w-[600px] h-[600px] bg-primary/5 rounded-full blur-[140px]" />
        <div className="absolute bottom-0 right-1/4 w-[500px] h-[500px] bg-tertiary/5 rounded-full blur-[120px]" />
        <div className="absolute inset-0 technical-grid opacity-30" />
      </div>

      <div className="relative z-10 max-w-6xl mx-auto px-6 md:px-10 py-16 md:py-24 flex flex-col min-h-screen">

        {/* ── Page header ── */}
        <header className="mb-12 md:mb-16 text-center">
          <p className="font-label text-xs text-primary tracking-[0.4em] uppercase mb-4">
            VRseClaw / Console / Start
          </p>
          <h1 className="font-headline tracking-tighter text-white leading-[1.05] mb-5">
            <span className="block text-5xl md:text-7xl font-extrabold">Choose your path</span>
          </h1>
          <p className="font-body text-on-surface-variant text-base md:text-lg max-w-xl mx-auto opacity-70 leading-relaxed">
            Start a brand-new module from a storyboard, or open an existing project to iterate.
          </p>
        </header>

        {/* ── Two big columns ── */}
        <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-8 items-stretch">

          {/* ── New Project ── */}
          <Link
            href="/new"
            className="group relative rounded-2xl overflow-hidden border border-white/5 hover:border-primary/40 bg-gradient-to-br from-white/[0.03] to-transparent hover:from-primary/[0.08] hover:to-tertiary/[0.04] transition-all duration-500 hover:scale-[1.01] flex flex-col p-8 md:p-10 min-h-[420px]"
          >
            {/* Glow halo on hover */}
            <div className="absolute -top-20 -right-20 w-72 h-72 bg-primary/20 rounded-full blur-[80px] opacity-0 group-hover:opacity-100 transition-opacity duration-700" />

            <div className="relative z-10 flex flex-col h-full">
              <div className="flex items-center gap-3 mb-6">
                <div className="w-12 h-12 rounded-xl bg-primary/15 border border-primary/30 flex items-center justify-center text-primary"
                  style={{ boxShadow: '0 0 30px rgba(204, 151, 255, 0.15)' }}>
                  <span className="material-symbols-outlined text-[24px]"
                    style={{ fontVariationSettings: "'FILL' 1" }}>
                    add_circle
                  </span>
                </div>
                <span className="font-label text-[10px] text-primary uppercase tracking-[0.3em]">
                  Mode 01
                </span>
              </div>

              <h2 className="font-headline font-extrabold text-3xl md:text-4xl tracking-tighter text-white mb-3">
                New Project
              </h2>
              <p className="font-body text-on-surface-variant text-sm md:text-base leading-relaxed mb-6 max-w-md">
                Upload a storyboard and let the agent run the full 9-stage build pipeline —
                preflight, scene setup, conversion, placement, ID harvest, story JSON, validation, save.
              </p>

              {/* Spec tiles */}
              <div className="grid grid-cols-2 gap-3 mt-auto mb-6">
                <div className="bg-white/[0.03] border border-white/5 rounded-lg p-3">
                  <div className="font-label text-[9px] text-on-surface-variant uppercase tracking-widest mb-1">
                    Typical duration
                  </div>
                  <div className="font-headline font-bold text-base text-white tabular-nums">~7 min</div>
                </div>
                <div className="bg-white/[0.03] border border-white/5 rounded-lg p-3">
                  <div className="font-label text-[9px] text-on-surface-variant uppercase tracking-widest mb-1">
                    Output
                  </div>
                  <div className="font-headline font-bold text-base text-white">Full module</div>
                </div>
              </div>

              <div className="flex items-center gap-2 text-primary font-label text-xs uppercase tracking-widest transition-transform duration-500 group-hover:translate-x-2">
                <span>Begin build</span>
                <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
              </div>
            </div>
          </Link>

          {/* ── Existing Project ── */}
          <Link
            href="/open"
            className="group relative rounded-2xl overflow-hidden border border-white/5 hover:border-tertiary/40 bg-gradient-to-br from-white/[0.03] to-transparent hover:from-tertiary/[0.08] hover:to-secondary/[0.04] transition-all duration-500 hover:scale-[1.01] flex flex-col p-8 md:p-10 min-h-[420px]"
          >
            <div className="absolute -bottom-20 -left-20 w-72 h-72 bg-tertiary/20 rounded-full blur-[80px] opacity-0 group-hover:opacity-100 transition-opacity duration-700" />

            <div className="relative z-10 flex flex-col h-full">
              <div className="flex items-center gap-3 mb-6">
                <div className="w-12 h-12 rounded-xl bg-tertiary/15 border border-tertiary/30 flex items-center justify-center text-tertiary"
                  style={{ boxShadow: '0 0 30px rgba(120, 180, 255, 0.15)' }}>
                  <span className="material-symbols-outlined text-[24px]"
                    style={{ fontVariationSettings: "'FILL' 1" }}>
                    folder_open
                  </span>
                </div>
                <span className="font-label text-[10px] text-tertiary uppercase tracking-[0.3em]">
                  Mode 02
                </span>
              </div>

              <h2 className="font-headline font-extrabold text-3xl md:text-4xl tracking-tighter text-white mb-3">
                Existing Project
              </h2>
              <p className="font-body text-on-surface-variant text-sm md:text-base leading-relaxed mb-6 max-w-md">
                Load a project&apos;s current state into the agent, then iterate via free-form corrections.
                Skips the full build — perfect for tweaks, quick edits, and resuming work.
              </p>

              <div className="grid grid-cols-2 gap-3 mt-auto mb-6">
                <div className="bg-white/[0.03] border border-white/5 rounded-lg p-3">
                  <div className="font-label text-[9px] text-on-surface-variant uppercase tracking-widest mb-1">
                    Prime duration
                  </div>
                  <div className="font-headline font-bold text-base text-white tabular-nums">~45-60 s</div>
                </div>
                <div className="bg-white/[0.03] border border-white/5 rounded-lg p-3">
                  <div className="font-label text-[9px] text-on-surface-variant uppercase tracking-widest mb-1">
                    Per correction
                  </div>
                  <div className="font-headline font-bold text-base text-white tabular-nums">~5-10 s</div>
                </div>
              </div>

              <div className="flex items-center gap-2 text-tertiary font-label text-xs uppercase tracking-widest transition-transform duration-500 group-hover:translate-x-2">
                <span>Open project</span>
                <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
              </div>
            </div>
          </Link>
        </div>

        {/* ── Footer links ── */}
        <footer className="mt-12 flex items-center justify-between text-[10px] font-label uppercase tracking-[0.3em] text-slate-500">
          <Link href="/" className="hover:text-primary transition-colors flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[14px]">arrow_back</span>
            Back to landing
          </Link>
          <Link href="/dashboard" className="hover:text-primary transition-colors flex items-center gap-1.5">
            View build history
            <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
          </Link>
        </footer>
      </div>
    </div>
  );
}
