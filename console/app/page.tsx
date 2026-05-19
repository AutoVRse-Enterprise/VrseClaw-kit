// Landing page — renders as a full-screen overlay above the console nav
import ParticleField from '@/components/particle-field';

export default function LandingPage() {
  return (
    <div className="fixed inset-0 z-[200] bg-[#050506] text-white font-body overflow-hidden select-none">

      {/* ── Particle Field ── */}
      <ParticleField />

      {/* ── Background Layer ── */}
      <div className="absolute inset-0 z-0">
        <div className="absolute inset-0 bg-gradient-to-tr from-black via-[#0d011a] to-black" />
        <div className="absolute inset-0 technical-grid" />
        {/* Central pulsing glow */}
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] obsidian-pulse" />
        {/* Floating data particles */}
        <div className="data-particle" style={{ top: '15%', left: '10%', '--px': '20px', '--py': '40px' } as React.CSSProperties} />
        <div className="data-particle" style={{ top: '80%', left: '15%', '--px': '-30px', '--py': '-50px', animationDelay: '2s' } as React.CSSProperties} />
        <div className="data-particle" style={{ top: '20%', right: '10%', '--px': '-40px', '--py': '60px', animationDelay: '5s' } as React.CSSProperties} />
        <div className="data-particle" style={{ top: '85%', right: '15%', '--px': '50px', '--py': '-30px', animationDelay: '7s' } as React.CSSProperties} />
      </div>


      {/* ── Main Canvas ── */}
      <main className="relative z-10 w-full h-screen flex flex-col items-center justify-center px-6">
        <div className="text-center space-y-12 max-w-5xl">

          {/* Logo mark */}
          <div className="relative inline-block">
            {/* Outer glow halo behind logo */}
            <div className="absolute inset-0 bg-primary/30 blur-[120px] rounded-full scale-[1.8] animate-pulse" />
            <div className="relative flex items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logo.png"
                alt="VRseClaw Logo"
                className="w-[168px] md:w-[216px] h-auto object-contain relative z-10 filter brightness-110 drop-shadow-[0_0_50px_rgba(204,151,255,0.5)]"
              />
            </div>
          </div>

          {/* Headlines */}
          <div className="space-y-6">
            {/* Status badge */}
            <div className="flex justify-center">
              <span className="font-label text-primary tracking-[0.5em] uppercase text-[9px] md:text-[10px] bg-primary/10 px-4 py-1.5 rounded-full border border-primary/30 backdrop-blur-sm">
                Neural Engine 4.0 // Ready
              </span>
            </div>

            <h1 className="font-headline tracking-tighter text-white leading-[1.05]">
              <span className="block text-6xl md:text-8xl font-extrabold mb-2">VRseClaw</span>
              <span className="block text-4xl md:text-6xl font-light text-on-surface-variant/80">
                AI Powered{' '}
                <span className="bg-clip-text text-transparent bg-gradient-to-r from-primary via-tertiary to-secondary font-bold">
                  Autonomous VR Builder
                </span>
              </span>
            </h1>

            <p className="font-body text-on-surface-variant text-lg md:text-xl max-w-2xl mx-auto leading-relaxed opacity-70">
              The next-generation engine for procedural VR architecture. Upload a storyboard, watch AI build your Unity scene in real time.
            </p>
          </div>

          {/* CTA */}
          <div className="pt-4 flex flex-col items-center gap-10">
            <a
              href="/console"
              className="glass-button group relative px-12 py-5 rounded-xl font-headline font-bold text-white text-lg transition-all duration-500 hover:scale-[1.05] active:scale-95 overflow-hidden flex items-center justify-center"
            >
              <span className="relative z-10 flex items-center gap-3">
                Enter Console
                <span className="material-symbols-outlined transition-transform duration-500 group-hover:translate-x-2">
                  arrow_forward
                </span>
              </span>
              <div className="absolute inset-0 bg-gradient-to-r from-white/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
            </a>
          </div>
        </div>

      </main>

      {/* ── Footer ── */}
      <footer className="fixed bottom-0 w-full px-8 py-8 z-50 flex items-center justify-between pointer-events-none">
        <div className="pointer-events-auto flex items-center gap-8">
          <span className="font-label text-[9px] text-slate-500 uppercase tracking-[0.3em]">© 2025 VRseClaw</span>
          <div className="h-[1px] w-12 bg-slate-800" />
          <a href="#" className="font-label text-[9px] text-slate-500 hover:text-primary transition-colors uppercase tracking-[0.3em]">Privacy</a>
          <a href="#" className="font-label text-[9px] text-slate-500 hover:text-primary transition-colors uppercase tracking-[0.3em]">Terms</a>
        </div>
        <div className="pointer-events-auto">
          <span className="font-label text-[9px] text-slate-500 uppercase tracking-widest">Powered by Claude Code</span>
        </div>
      </footer>

      {/* ── Mobile Bottom Nav ── */}
      <div className="md:hidden fixed bottom-0 left-0 w-full bg-[#050506]/40 backdrop-blur-2xl z-[100] flex justify-around items-center py-5 px-6 border-t border-white/5">
        <a href="/dashboard" className="flex flex-col items-center gap-1.5 text-primary">
          <span className="material-symbols-outlined text-2xl">vibration</span>
          <span className="font-label text-[8px] uppercase tracking-widest">Console</span>
        </a>
        <a href="/new" className="flex flex-col items-center gap-1.5 text-slate-500 hover:text-white transition-colors">
          <span className="material-symbols-outlined text-2xl">add_circle</span>
          <span className="font-label text-[8px] uppercase tracking-widest">New Build</span>
        </a>
        <a href="/settings" className="flex flex-col items-center gap-1.5 text-slate-500 hover:text-white transition-colors">
          <span className="material-symbols-outlined text-2xl">settings</span>
          <span className="font-label text-[8px] uppercase tracking-widest">Settings</span>
        </a>
      </div>
    </div>
  );
}
