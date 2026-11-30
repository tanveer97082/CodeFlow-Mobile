import { Download } from 'lucide-react';

export type ActiveTab = 'source' | 'prototype' | 'architecture';

interface TopBarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onDownloadZip: () => void;
}

const NAV_ITEMS: { id: ActiveTab; label: string }[] = [
  { id: 'source', label: 'Source Code' },
  { id: 'prototype', label: 'Live Prototype' },
  { id: 'architecture', label: 'Architecture' },
];

export function TopBar({ activeTab, onSelectTab, onDownloadZip }: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#242424] bg-black/95 backdrop-blur-sm">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-8 px-4 sm:px-6">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('source')}
          className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 hover:text-[#007ACC] transition-colors cursor-pointer"
        >
          CodeGecko
        </button>

        {/* Zone 2: Concise Single-Line Navigation Links (Desktop) */}
        <nav
          aria-label="Primary sections"
          className="hidden md:flex items-center gap-6"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => onSelectTab(item.id)}
                className={`relative py-4 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isActive
                    ? 'text-white'
                    : 'text-[#A3A3A3] hover:text-white'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[2px] bg-[#007ACC]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onDownloadZip}
            className="inline-flex h-9 items-center gap-2 rounded-md bg-white px-4 text-xs font-semibold text-black whitespace-nowrap shrink-0 hover:bg-[#007ACC] hover:text-black transition-colors cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Download ZIP</span>
          </button>
        </div>
      </div>

      {/* Mobile Full-Width Navigation Row (zero clipping, stays within 15% sticky height cap) */}
      <nav
        aria-label="Mobile sections"
        className="grid grid-cols-3 border-t border-[#1E1E1E] md:hidden"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onSelectTab(item.id)}
              className={`relative flex h-10 items-center justify-center text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                isActive ? 'text-white' : 'text-[#A3A3A3]'
              }`}
            >
              {item.label}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-3 bottom-0 h-[2px] bg-[#007ACC]"
                />
              )}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
