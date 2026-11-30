import { useState } from 'react';
import type { FormEvent } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Clock3,
  Maximize2,
  Minimize2,
  Plus,
  Send,
  Undo2,
  X,
} from 'lucide-react';

interface CopilotAgentPanelProps {
  activeFile: string;
  onClose: () => void;
  onPromptFocus: () => void;
  onKeep: () => void;
  onUndo: () => void;
  onFullscreen: () => void;
  fullscreen: boolean;
}

interface AgentActivity {
  id: number;
  title: string;
  detail: string;
  status: 'done' | 'running';
  duration?: string;
}

const INITIAL_ACTIVITY: AgentActivity[] = [
  { id: 1, title: 'Thinking...', detail: 'Planning changes for the active workspace', status: 'done', duration: '1.2s' },
  { id: 2, title: 'Searched for "contextId"', detail: 'src/project · 4 matches', status: 'done' },
  { id: 3, title: 'Read 2 files', detail: 'kotlinCore.ts · manifestAndRes.ts', status: 'done' },
  { id: 4, title: 'Edited active file', detail: '+1  −0', status: 'done' },
  { id: 5, title: 'Run build/tests', detail: 'BUILD SUCCESSFUL · 38 tasks', status: 'done' },
];

export function CopilotAgentPanel({
  activeFile,
  onClose,
  onPromptFocus,
  onKeep,
  onUndo,
  onFullscreen,
  fullscreen,
}: CopilotAgentPanelProps) {
  const [activities, setActivities] = useState(() =>
    INITIAL_ACTIVITY.map((activity) =>
      activity.title.startsWith('Edited ') ? { ...activity, title: `Edited ${activeFile}` } : activity
    )
  );
  const [sessions, setSessions] = useState<Record<string, AgentActivity[]>>({
    Today: INITIAL_ACTIVITY.map((activity) =>
      activity.title.startsWith('Edited ') ? { ...activity, title: `Edited ${activeFile}` } : activity
    ),
    Archived: [],
  });
  const [prompt, setPrompt] = useState('');
  const [sessionsOpen, setSessionsOpen] = useState(false);
  const [session, setSession] = useState('Today');
  const [expandedIds, setExpandedIds] = useState<number[]>([1, 3, 5]);
  const [reviewKept, setReviewKept] = useState(false);
  const [nextId, setNextId] = useState(INITIAL_ACTIVITY.length + 1);

  const submitPrompt = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleanPrompt = prompt.trim();
    if (!cleanPrompt) return;
    const updatedActivities = [
      ...activities,
      {
        id: nextId,
        title: 'Prompt sent to Copilot',
        detail: cleanPrompt,
        status: 'running' as const,
      },
    ];
    setActivities(updatedActivities);
    setSessions((current) => ({ ...current, [session]: updatedActivities }));
    setExpandedIds((current) => [...current, nextId]);
    setNextId((current) => current + 1);
    setPrompt('');
  };

  const toggleActivity = (id: number) => {
    setExpandedIds((current) =>
      current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id]
    );
  };

  return (
    <section className="relative flex h-full min-w-0 flex-col bg-[#0A0A0A] text-white" aria-label="Copilot Agent">
      <header className="flex h-8 shrink-0 items-center justify-between border-b border-[#2A2A2A] px-2">
        <div className="flex min-w-0 items-center gap-1">
          <button
            type="button"
            onClick={() => setSessionsOpen((open) => !open)}
            className="flex min-w-0 items-center gap-1 font-mono text-[10px] font-semibold hover:text-[#007ACC]"
            aria-expanded={sessionsOpen}
          >
            <span>Copilot</span>
            <ChevronDown className="h-3 w-3 shrink-0" />
          </button>
          <span className="truncate text-[9px] text-[#8E8E93]">{session}</span>
        </div>
        <div className="flex shrink-0 items-center">
          <button
            type="button"
            aria-label={fullscreen ? 'Restore Copilot panel' : 'Expand Copilot panel'}
            onClick={onFullscreen}
            className="rounded p-1 text-[#8E8E93] hover:bg-[#1E1E1E] hover:text-white"
          >
            {fullscreen ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
          </button>
          <button
            type="button"
            aria-label="Close Copilot Chat"
            onClick={onClose}
            className="rounded p-1 text-[#8E8E93] hover:bg-[#1E1E1E] hover:text-white"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      </header>

      {sessionsOpen && (
        <div className="absolute left-2 top-8 z-30 w-40 rounded border border-[#2A2A2A] bg-[#141414] p-1 shadow-xl">
          {['New Session', ...Object.keys(sessions).filter((entry) => entry !== 'Archived'), 'Archived'].map((entry) => (
            <button
              key={entry}
              type="button"
              onClick={() => {
                if (entry === 'New Session') {
                  const sessionCount = Object.keys(sessions).filter((name) => name.startsWith('Session ')).length + 1;
                  const newSession = `Session ${sessionCount}`;
                  setSessions((current) => ({ ...current, [newSession]: [] }));
                  setActivities([]);
                  setSession(newSession);
                  setReviewKept(false);
                } else {
                  setSession(entry);
                  setActivities(sessions[entry] ?? []);
                }
                setSessionsOpen(false);
              }}
              className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[10px] text-[#D4D4D4] hover:bg-[#1E1E1E]"
            >
              {entry === 'New Session' ? <Plus className="h-3 w-3" /> : <Clock3 className="h-3 w-3" />}
              {entry}
            </button>
          ))}
        </div>
      )}

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <div className="border-b border-[#2A2A2A] px-2 py-1.5">
          <div className="mb-1 flex items-center justify-between gap-1 text-[9px]">
            <span className="truncate font-mono text-[#D4D4D4]">{activeFile} · 1 file changed</span>
            <span className="shrink-0 text-[#8E8E93]">+1 −0</span>
          </div>
          <div className="flex gap-1">
            <button
              type="button"
              disabled={reviewKept}
              onClick={() => {
                onKeep();
                setReviewKept(true);
              }}
              className="inline-flex h-6 flex-1 items-center justify-center gap-1 rounded bg-[#007ACC] text-[9px] font-semibold text-white disabled:opacity-50"
            >
              <Check className="h-3 w-3" /> {reviewKept ? 'Kept' : 'Keep'}
            </button>
            <button
              type="button"
              onClick={() => {
                onUndo();
                setReviewKept(false);
              }}
              className="inline-flex h-6 flex-1 items-center justify-center gap-1 rounded border border-[#2A2A2A] text-[9px] text-[#D4D4D4] hover:bg-[#1E1E1E]"
            >
              <Undo2 className="h-3 w-3" /> Undo
            </button>
          </div>
        </div>

        <div className="space-y-0.5 p-1.5">
          {activities.length === 0 && (
            <p className="px-1 py-3 text-center text-[10px] text-[#8E8E93]">Start a new agent session.</p>
          )}
          {activities.map((activity) => {
            const expanded = expandedIds.includes(activity.id);
            return (
              <article key={activity.id} className="rounded px-1 py-1 hover:bg-[#141414]">
                <button
                  type="button"
                  onClick={() => toggleActivity(activity.id)}
                  className="flex w-full items-start gap-1 text-left"
                  aria-expanded={expanded}
                >
                  {expanded ? (
                    <ChevronDown className="mt-0.5 h-3 w-3 shrink-0 text-[#8E8E93]" />
                  ) : (
                    <ChevronRight className="mt-0.5 h-3 w-3 shrink-0 text-[#8E8E93]" />
                  )}
                  <span className="min-w-0 flex-1 text-[9px] leading-4 text-[#D4D4D4]">{activity.title}</span>
                  {activity.status === 'running' && (
                    <span className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-[#007ACC]" />
                  )}
                  {activity.duration && <span className="shrink-0 text-[8px] text-[#8E8E93]">{activity.duration}</span>}
                </button>
                {expanded && (
                  <div className="ml-4 mt-0.5 border-l border-[#2A2A2A] pl-1.5 text-[8px] leading-3 text-[#8E8E93]">
                    {activity.title === 'Run build/tests' && (
                      <span className="mb-0.5 block rounded bg-black px-1 py-0.5 font-mono text-[#D4D4D4]">$ ./gradlew test</span>
                    )}
                    {activity.detail}
                    {activity.title.startsWith('Edited') && <span className="ml-1 text-[#8E8E93]">Diff available</span>}
                  </div>
                )}
              </article>
            );
          })}
        </div>

        <form onSubmit={submitPrompt} className="mt-auto border-t border-[#2A2A2A] p-1.5">
          <textarea
            value={prompt}
            onChange={(event) => setPrompt(event.currentTarget.value)}
            onFocus={onPromptFocus}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
            placeholder="Ask Copilot..."
            aria-label="Ask Copilot"
            rows={2}
            className="w-full resize-none rounded border border-[#2A2A2A] bg-black p-1.5 text-[10px] text-white placeholder:text-[#737373] focus:border-[#007ACC] focus:outline-none"
          />
          <div className="mt-1 flex items-center justify-between">
            <span className="truncate text-[8px] text-[#8E8E93]">⌘↵ to send · IME ready</span>
            <button
              type="submit"
              aria-label="Send prompt"
              disabled={!prompt.trim()}
              className="rounded bg-[#1E1E1E] p-1.5 text-[#D4D4D4] hover:bg-[#007ACC] hover:text-white disabled:opacity-40"
            >
              <Send className="h-3 w-3" />
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
