import { useMemo, useState } from 'react';
import { Check, Copy, FileCode2, FolderTree, Search } from 'lucide-react';
import { FileCategory, ProjectConfig, ProjectFile } from '../project/types';
import { buildAsciiFolderTree } from '../project/projectAssembler';
import { CodeHighlighter } from './CodeHighlighter';

interface SourceExplorerProps {
  files: ProjectFile[];
  selectedPath: string;
  onSelectPath: (path: string) => void;
  config: ProjectConfig;
  onUpdateConfig: (patch: Partial<ProjectConfig>) => void;
}

const CATEGORY_FILTERS: { id: 'all' | FileCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'kotlin', label: 'Kotlin' },
  { id: 'gradle', label: 'Gradle' },
  { id: 'manifest', label: 'Manifest' },
  { id: 'resources', label: 'XML UI' },
  { id: 'extension', label: 'Bridge' },
  { id: 'ci', label: 'CI' },
];

export function SourceExplorer({
  files,
  selectedPath,
  onSelectPath,
  config,
  onUpdateConfig,
}: SourceExplorerProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | FileCategory>('all');
  const [showFolderTree, setShowFolderTree] = useState(false);
  const [copiedPath, setCopiedPath] = useState<string | null>(null);

  const filteredFiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return files.filter((file) => {
      const matchesCategory = categoryFilter === 'all' || file.category === categoryFilter;
      if (!matchesCategory) return false;
      if (!q) return true;
      return (
        file.path.toLowerCase().includes(q) ||
        file.name.toLowerCase().includes(q) ||
        file.summary.toLowerCase().includes(q)
      );
    });
  }, [files, searchQuery, categoryFilter]);

  const activeFile = useMemo(
    () => files.find((f) => f.path === selectedPath) ?? files[0],
    [files, selectedPath]
  );

  const asciiTree = useMemo(() => buildAsciiFolderTree(files), [files]);

  const totalLines = useMemo(
    () => files.reduce((sum, f) => sum + f.content.split('\n').length, 0),
    [files]
  );

  const handleCopy = async () => {
    const textToCopy = showFolderTree ? asciiTree : activeFile.content;
    const key = showFolderTree ? '__tree__' : activeFile.path;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopiedPath(key);
      setTimeout(() => setCopiedPath(null), 1800);
    } catch {
      setCopiedPath(key);
      setTimeout(() => setCopiedPath(null), 1800);
    }
  };

  const activeLineCount = activeFile.content.split('\n').length;

  return (
    <div className="mx-auto flex max-w-[1440px] flex-col lg:h-[calc(100vh-3.5rem)] lg:flex-row lg:overflow-hidden">
      {/* Left Sidebar: Project Tree + Repo Config */}
      <aside className="w-full shrink-0 border-b border-[#242424] bg-[#070707] lg:w-[300px] lg:h-full lg:border-b-0 lg:border-r flex flex-col min-h-0">
        <div className="border-b border-[#1E1E1E] p-4 shrink-0">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-display text-sm font-semibold text-white whitespace-nowrap">
              Project Files
            </h2>
            <span className="font-mono text-[11px] text-[#A3A3A3] tabular-nums whitespace-nowrap">
              {files.length} files · {totalLines.toLocaleString()} LOC
            </span>
          </div>

          <div className="relative mt-3">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#737373]"
              aria-hidden="true"
            />
            <input
              type="text"
              aria-label="Filter Android project files"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Kotlin, Gradle, XML..."
              className="h-9 w-full rounded-md border border-[#262626] bg-black pl-9 pr-3 text-xs text-white placeholder-[#737373] focus:border-[#007ACC] focus:outline-none"
            />
          </div>

          {/* Interactive Category Filter Bar */}
          <div className="mt-3 flex flex-wrap gap-1">
            {CATEGORY_FILTERS.map((cat) => {
              const active = categoryFilter === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategoryFilter(cat.id)}
                  className={`rounded px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-white text-black'
                      : 'bg-[#121212] text-[#A3A3A3] hover:text-white'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* File List */}
        <div className="flex-1 min-h-0 overflow-y-auto p-2 max-h-[280px] lg:max-h-none">
          {filteredFiles.length === 0 ? (
            <div className="px-3 py-8 text-center">
              <p className="text-xs text-[#A3A3A3]">No project files match "{searchQuery}".</p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setCategoryFilter('all');
                }}
                className="mt-2 text-xs font-medium text-[#007ACC] hover:underline cursor-pointer"
              >
                Reset filters
              </button>
            </div>
          ) : (
            <ul className="space-y-0.5">
              {filteredFiles.map((file) => {
                const isSelected = !showFolderTree && file.path === activeFile.path;
                return (
                  <li key={file.path}>
                    <button
                      type="button"
                      onClick={() => {
                        setShowFolderTree(false);
                        onSelectPath(file.path);
                      }}
                      className={`group flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#171717] text-white'
                          : 'text-[#A3A3A3] hover:bg-[#0F0F0F] hover:text-white'
                      }`}
                    >
                      <FileCode2
                        className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                          isSelected ? 'text-[#007ACC]' : 'text-[#525252] group-hover:text-[#A3A3A3]'
                        }`}
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-mono text-xs font-medium">
                          {file.name}
                        </div>
                        <div className="truncate text-[10.5px] text-[#737373]">
                          {file.path}
                        </div>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Dynamic GitHub Releases & Google Credential Manager Config */}
        <div className="border-t border-[#1E1E1E] bg-[#050505] p-3.5 shrink-0">
          <p className="text-xs font-semibold text-white">
            BuildConfig Bindings
          </p>
          <p className="mt-0.5 text-[11px] text-[#8A8A8A]">
            Live-updates <code className="font-mono text-[#D4D4D4]">app/build.gradle.kts</code> &amp; ZIP.
          </p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <div>
              <label
                htmlFor="github-owner-input"
                className="block text-[10.5px] text-[#8A8A8A]"
              >
                GitHub Owner
              </label>
              <input
                id="github-owner-input"
                type="text"
                value={config.githubOwner}
                onChange={(e) => onUpdateConfig({ githubOwner: e.target.value })}
                className="mt-1 h-7.5 w-full rounded border border-[#262626] bg-black px-2 font-mono text-xs text-white focus:border-[#007ACC] focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="github-repo-input"
                className="block text-[10.5px] text-[#8A8A8A]"
              >
                Repository
              </label>
              <input
                id="github-repo-input"
                type="text"
                value={config.githubRepo}
                onChange={(e) => onUpdateConfig({ githubRepo: e.target.value })}
                className="mt-1 h-7.5 w-full rounded border border-[#262626] bg-black px-2 font-mono text-xs text-white focus:border-[#007ACC] focus:outline-none"
              />
            </div>
          </div>
          <div className="mt-2">
            <label
              htmlFor="google-client-id-input"
              className="block text-[10.5px] text-[#8A8A8A]"
            >
              Google Web Client ID (Credential Manager)
            </label>
            <input
              id="google-client-id-input"
              type="text"
              value={config.googleWebClientId}
              onChange={(e) => onUpdateConfig({ googleWebClientId: e.target.value })}
              className="mt-1 h-7.5 w-full rounded border border-[#262626] bg-black px-2 font-mono text-[11px] text-white focus:border-[#007ACC] focus:outline-none"
            />
          </div>
        </div>
      </aside>

      {/* Main Code Editor Viewport */}
      <section className="flex-1 min-w-0 flex flex-col bg-black">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#242424] bg-[#070707] px-5 py-3.5">
          <div className="min-w-0">
            <h1 className="truncate font-mono text-sm font-semibold text-white">
              {showFolderTree ? 'CodeGecko / Full Folder Structure' : activeFile.path}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#A3A3A3]">
              {showFolderTree ? (
                <>
                  <span>Complete Gradle &amp; Kotlin Tree</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{files.length} files</span>
                  <span aria-hidden="true">·</span>
                  <span>Zero placeholders</span>
                </>
              ) : (
                <>
                  <span className="capitalize">{activeFile.language}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{activeLineCount} lines</span>
                  <span aria-hidden="true">·</span>
                  <span>compileSdk 35 / Java 17</span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowFolderTree((prev) => !prev)}
              className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                showFolderTree
                  ? 'border-[#007ACC] bg-[#007ACC] text-black'
                  : 'border-[#262626] bg-black text-white hover:border-white'
              }`}
            >
              <FolderTree className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{showFolderTree ? 'Back to File' : 'Folder Tree'}</span>
            </button>

            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#262626] bg-black px-3 text-xs font-medium text-white whitespace-nowrap hover:border-white transition-colors cursor-pointer"
            >
              {copiedPath === (showFolderTree ? '__tree__' : activeFile.path) ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#007ACC]" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy File</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* File Role Summary Strip */}
        <div className="border-b border-[#1A1A1A] bg-[#040404] px-5 py-2.5 text-xs text-[#A3A3A3]">
          {showFolderTree
            ? 'Modular Android application structure using Mozilla GeckoView, Kotlin Coroutines/Flow, Material 3 ViewBinding, built-in WebExtension bridge, and Temurin JDK 17 CI.'
            : activeFile.summary}
        </div>

        {/* Code Area */}
        <div className="flex-1 min-h-0 overflow-auto">
          <CodeHighlighter
            code={showFolderTree ? asciiTree : activeFile.content}
            language={showFolderTree ? 'tree' : activeFile.language}
          />
        </div>
      </section>
    </div>
  );
}
