import type { Metadata } from 'next';
import './globals.css';
import McpStatusBadge from '@/components/mcp-status-badge';
import AppSidebar from '@/components/app-sidebar';

export const metadata: Metadata = {
  title: 'VRseClaw',
  description: 'AI-powered VR training module builder',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Manrope:wght@200;400;700;800&family=Space+Grotesk:wght@300;500;700&family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@24,400,0,0&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-[#050506] text-slate-200 antialiased">

        {/* ── Fixed Top Nav ── z-50, slides over sidebar */}
        <header className="fixed top-0 w-full z-50 flex justify-between items-center px-6 h-16
                           bg-[#050506]/80 backdrop-blur-xl border-b border-white/5
                           shadow-[0px_4px_30px_rgba(132,44,211,0.06)]">

          {/* Left: logo wordmark */}
          <a href="/" className="flex items-center gap-2.5 hover:opacity-90 transition-opacity">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="VRseClaw" className="w-7 h-7 object-contain drop-shadow-[0_0_8px_rgba(204,151,255,0.5)]" />
            <span className="text-xl font-bold tracking-tighter text-white font-headline">VRseClaw</span>
          </a>

          {/* Center: nav links */}
          <div className="hidden md:flex gap-8 items-center">
            <a href="/dashboard" className="text-slate-400 hover:text-white transition-colors font-body text-sm">
              Dashboard
            </a>
            <a href="/settings" className="text-slate-400 hover:text-white transition-colors font-body text-sm">
              Settings
            </a>
          </div>

          {/* Right: status + MCP + new build + avatar */}
          <div className="flex items-center gap-4">
            <span className="font-label text-xs tracking-widest text-slate-500 uppercase hidden sm:inline-block">
              Queue: —
            </span>

            {/* MCP connection status */}
            <McpStatusBadge />

            <a
              href="/new"
              className="bg-primary/10 border border-primary/20 text-primary px-4 py-1.5 rounded-lg text-xs font-label font-medium hover:bg-primary/20 transition-all active:scale-95 uppercase tracking-widest"
            >
              + New Build
            </a>

            {/* Avatar placeholder */}
            <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-primary to-tertiary border border-white/10 flex items-center justify-center text-[10px] font-bold text-on-primary font-headline">
              VR
            </div>
          </div>

          {/* Bottom separator glow */}
          <div className="absolute bottom-0 left-0 bg-gradient-to-r from-transparent via-primary/20 to-transparent h-[1px] w-full" />
        </header>

        {/* ── Sidebar (hidden on landing page — landing renders at z-[200]) ── */}
        <AppSidebar />

        {/* ── Main content — offset for sidebar + top nav ── */}
        <main className="ml-64 pt-16 min-h-screen">
          {children}
        </main>

        {/* ── Footer ── */}
        <footer className="ml-64 border-t border-white/5 py-6 text-center text-[10px] text-slate-600 font-label tracking-widest uppercase">
          VRseClaw — Powered by Claude Code
        </footer>

      </body>
    </html>
  );
}
