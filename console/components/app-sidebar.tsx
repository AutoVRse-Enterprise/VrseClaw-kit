'use client';

import { usePathname } from 'next/navigation';
import Link from 'next/link';

const NAV_ITEMS = [
  { href: '/new',        icon: 'bolt',          label: 'Generator'  },
  { href: '/storyboard', icon: 'description',   label: 'Storyboard' },
  { href: '/dashboard',  icon: 'database',      label: 'Library'    },
  { href: '/settings',   icon: 'deployed_code', label: 'Settings'   },
];

export default function AppSidebar() {
  const pathname = usePathname();

  return (
    <aside className="fixed left-0 top-0 h-full w-64 bg-[#0e0e0f] flex flex-col p-4 z-40 pt-20 border-r border-white/5">

      {/* Logo + status */}
      <div className="flex items-center gap-3 mb-10 px-2">
        <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
        <div>
          <p className="text-primary font-black text-lg font-headline leading-none">VRseClaw</p>
          <p className="text-[10px] font-label text-slate-500 uppercase tracking-tighter">AI Engine Active</p>
        </div>
      </div>

      {/* Nav items */}
      <nav className="flex-1 space-y-1">
        {NAV_ITEMS.map(({ href, icon, label }) => {
          const isActive = pathname === href || pathname.startsWith(href + '/');
          return (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-3 px-4 py-3 rounded-lg transition-all ease-in-out duration-200 ${
                isActive
                  ? 'text-violet-400 font-bold bg-surface-container-high'
                  : 'text-slate-500 hover:bg-violet-500/10 hover:text-violet-200'
              }`}
            >
              <span className="material-symbols-outlined text-[20px]">{icon}</span>
              <span className="font-label text-sm tracking-tight">{label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Bottom: Pro card + help/logout */}
      <div className="mt-auto space-y-4">
        <div className="p-4 rounded-xl bg-gradient-to-br from-primary/10 to-tertiary/10 border border-white/5">
          <p className="text-xs font-label text-slate-400 mb-2 uppercase tracking-widest">Pro Access</p>
          <button className="w-full py-2 bg-primary text-on-primary text-xs font-bold rounded-lg hover:shadow-[0_0_15px_rgba(204,151,255,0.4)] transition-all font-label">
            Upgrade to Pro
          </button>
        </div>

        <div className="space-y-1 pt-4 border-t border-white/5">
          <a href="#" className="flex items-center gap-3 px-4 py-2 text-slate-500 hover:text-violet-200 transition-colors">
            <span className="material-symbols-outlined text-[18px]">help</span>
            <span className="font-label text-xs">Help</span>
          </a>
          <a href="#" className="flex items-center gap-3 px-4 py-2 text-slate-500 hover:text-red-400 transition-colors">
            <span className="material-symbols-outlined text-[18px]">logout</span>
            <span className="font-label text-xs">Logout</span>
          </a>
        </div>
      </div>
    </aside>
  );
}
