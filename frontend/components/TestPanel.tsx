/**
 * TestPanel.tsx
 * LearnIQ — Selenium Test Control Panel
 * Embedded at /tests in the React frontend.
 * Communicates with the Flask panel server via /panel-api proxy (port 5050).
 */
import React, {
  useCallback, useEffect, useRef, useState,
} from 'react';
import {
  BrainCircuit,
  CheckCircle2,
  XCircle,
  Clock,
  Timer,
  History,
  RefreshCw,
  Rocket,
  ChevronRight,
  Menu,
  Play,
  Terminal,
  Trophy,
  Zap,
  BookOpen,
  Search
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

// ── Types ─────────────────────────────────────────────────────────────────────
interface TestItem {
  id: string;
  file: string;
  cls: string;
  fn: string;
}

interface TestStatus {
  [id: string]: '⏳' | '✅' | '❌' | '🔴' | '';
}

interface Speed { label: string; ms: number; title: string; }
const SPEEDS: Speed[] = [
  { label: 'Default', ms: 0, title: 'Direct execution (assessment mode)' },
  { label: 'Observational', ms: 600, title: '600ms paced (classroom observation)' },
  { label: 'Instructional', ms: 1200, title: '1.2s paced (instructional review)' },
  { label: 'Analytical', ms: 2500, title: '2.5s paced (deep analytical review)' },
];

// ── ANSI → React spans ────────────────────────────────────────────────────────
const ANSI: Record<number, string> = {
  30: '#484f58', 31: '#f85149', 32: '#3fb950', 33: '#d29922',
  34: '#58a6ff', 35: '#bc8cff', 36: '#39d353', 37: '#c9d1d9',
  90: '#6e7681', 91: '#ffa198', 92: '#56d364', 93: '#e3b341',
  94: '#79c0ff', 95: '#d2a8ff', 96: '#56d364', 97: '#f0f6fc',
};

function ansiToSpans(raw: string): React.ReactNode[] {
  const parts = raw.split(/(\x1b\[[0-9;]*m)/);
  const nodes: React.ReactNode[] = [];
  let bold = false;
  let color: string | null = null;
  let key = 0;

  for (const part of parts) {
    if (part.startsWith('\x1b[')) {
      const codes = part.slice(2, -1).split(';').map(Number);
      for (const c of codes) {
        if (c === 0) { bold = false; color = null; }
        if (c === 1) { bold = true; }
        if ((c >= 30 && c <= 37) || (c >= 90 && c <= 97)) color = ANSI[c] ?? null;
      }
    } else if (part) {
      const style: React.CSSProperties = {};
      if (bold) style.fontWeight = 'bold';
      if (color) style.color = color;
      nodes.push(<span key={key++} style={style}>{part}</span>);
    }
  }
  return nodes;
}

function lineClass(raw: string): string {
  const s = raw.replace(/\x1b\[[0-9;]*m/g, '');
  if (/PASSED/.test(s)) return 'var(--emerald-500, #10b981)';
  if (/FAILED|ERROR/.test(s)) return 'var(--red-500, #ef4444)';
  if (/WARNING|WARN/.test(s)) return 'var(--amber-500, #f59e0b)';
  if (/^\s*(=+|-+)\s*$/.test(s)) return 'var(--muted-foreground, #71717a)';
  if (/\[INFO\]|\[DEBUG\]/.test(s)) return 'var(--primary, #6366f1)';
  return '';
}

// ── Group helpers ─────────────────────────────────────────────────────────────
type Grouped = Record<string, Record<string, TestItem[]>>;

function groupTests(tests: TestItem[]): Grouped {
  const out: Grouped = {};
  for (const t of tests) {
    const cls = t.cls || '__';
    if (!out[t.file]) out[t.file] = {};
    if (!out[t.file][cls]) out[t.file][cls] = [];
    out[t.file][cls].push(t);
  }
  return out;
}

// ── Panel offset for the sticky header ───────────────────────────────────────
const PANEL_API = '/panel-api';

// ═════════════════════════════════════════════════════════════════════════════
// Component
// ═════════════════════════════════════════════════════════════════════════════
const TestPanel: React.FC = () => {
  // ── State ──────────────────────────────────────────────────────────────────
  const [allTests, setAllTests] = useState<TestItem[]>([]);
  const [order, setOrder] = useState<string[]>([]);       // ordered IDs
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [testStatus, setTestStatus] = useState<TestStatus>({});
  const [query, setQuery] = useState('');
  const [speed, setSpeed] = useState<Speed>(SPEEDS[0]);
  const [headless, setHeadless] = useState(false);
  const [running, setRunning] = useState(false);
  const [panelReady, setPanelReady] = useState<boolean | null>(null); // null=checking
  const [lines, setLines] = useState<string[]>([
    '\x1b[34mCurriculum Assessment Engine ready. Please select lab activities to begin validation.\x1b[0m\n',
  ]);
  const [stats, setStats] = useState({ passed: 0, failed: 0, skipped: 0, total: 0 });
  const [elapsed, setElapsed] = useState('');
  const [progress, setProgress] = useState(0);
  const [verdict, setVerdict] = useState<'pass' | 'fail' | null>(null);
  const [activeTab, setActiveTab] = useState<'terminal' | 'results'>('terminal');

  // ── Refs ───────────────────────────────────────────────────────────────────
  const termRef = useRef<HTMLDivElement>(null);
  const sseRef = useRef<EventSource | null>(null);
  const startRef = useRef<number>(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const dragSrc = useRef<string | null>(null);

  // ── Ping panel ─────────────────────────────────────────────────────────────
  useEffect(() => {
    fetch(`${PANEL_API}/api/status`)
      .then(r => r.ok ? setPanelReady(true) : setPanelReady(false))
      .catch(() => setPanelReady(false));
  }, []);

  // ── Load tests ─────────────────────────────────────────────────────────────
  const loadTests = useCallback(async () => {
    setAllTests([]);
    try {
      const r = await fetch(`${PANEL_API}/api/tests`);
      const ts: TestItem[] = await r.json();
      setAllTests(ts);
      setOrder(ts.map(t => t.id));
      setChecked(new Set(ts.map(t => t.id)));
      setTestStatus({});
    } catch { }
  }, []);

  useEffect(() => { loadTests(); }, [loadTests]);

  // ── Auto-scroll terminal ───────────────────────────────────────────────────
  useEffect(() => {
    const el = termRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines]);

  // ── Run ────────────────────────────────────────────────────────────────────
  const run = useCallback(async () => {
    const selectedIds = order.filter(id => checked.has(id));
    if (!selectedIds.length) {
      setLines(prev => [...prev, '\x1b[33m⚠  No tests selected.\x1b[0m\n']);
      return;
    }

    setRunning(true);
    setVerdict(null);
    setProgress(0);
    setStats({ passed: 0, failed: 0, skipped: 0, total: 0 });
    setTestStatus(prev => {
      const next = { ...prev };
      selectedIds.forEach(id => { next[id] = '⏳'; });
      return next;
    });
    setLines(prev => [
      ...prev,
      `\n\x1b[35m${'═'.repeat(60)}\n  Running ${selectedIds.length} test(s)  ·  delay=${speed.ms}ms  ·  headless=${headless}\n${'═'.repeat(60)}\x1b[0m\n\n`,
    ]);

    startRef.current = Date.now();
    timerRef.current = setInterval(() => {
      setElapsed(((Date.now() - startRef.current) / 1000).toFixed(1) + 's');
    }, 100);

    try {
      const res = await fetch(`${PANEL_API}/api/run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tests: selectedIds, delay: speed.ms, headless }),
      });
      if (!res.ok) {
        const e = await res.json().catch(() => ({}));
        setLines(prev => [...prev, `\x1b[31m⛔ ${e.error || 'Run failed'}\x1b[0m\n`]);
        setRunning(false);
        clearInterval(timerRef.current!);
        return;
      }
    } catch (e) {
      setLines(prev => [...prev, `\x1b[31m⛔ Cannot reach panel server: ${e}\x1b[0m\n`]);
      setRunning(false);
      clearInterval(timerRef.current!);
      return;
    }

    // SSE stream
    if (sseRef.current) sseRef.current.close();
    const sse = new EventSource(`${PANEL_API}/api/stream`);
    sseRef.current = sse;

    sse.onmessage = (ev) => {
      const data = JSON.parse(ev.data);
      if (data?.__done__) {
        sse.close();
        setRunning(false);
        clearInterval(timerRef.current!);
        const ok = data.rc === 0;
        setVerdict(ok ? 'pass' : 'fail');
        setProgress(100);
        setActiveTab('results');
        setLines(prev => [
          ...prev,
          ok
            ? '\n\x1b[32m✅  All selected tests passed!\x1b[0m\n'
            : '\n\x1b[31m❌  Some tests failed.\x1b[0m\n',
        ]);
        return;
      }
      if (typeof data === 'string') processLine(data);
    };
    sse.onerror = () => { sse.close(); setRunning(false); clearInterval(timerRef.current!); };
  }, [order, checked, speed, headless]);

  // ── Process a single output line ───────────────────────────────────────────
  const processLine = useCallback((raw: string) => {
    setLines(prev => [...prev, raw]);

    const s = raw.replace(/\x1b\[[0-9;]*m/g, '');

    // Update stats from summary lines
    const mp = s.match(/(\d+) passed/);
    const mf = s.match(/(\d+) failed/);
    const ms = s.match(/(\d+) skipped/);
    const mc = s.match(/collected (\d+) items?/);
    if (mp || mf || ms || mc) {
      setStats(prev => ({
        passed: mp ? parseInt(mp[1]) : prev.passed,
        failed: mf ? parseInt(mf[1]) : prev.failed,
        skipped: ms ? parseInt(ms[1]) : prev.skipped,
        total: mc ? parseInt(mc[1]) : prev.total,
      }));
    }

    // Per-test icons
    // Verbose pytest format:  "tests/path.py::Class::fn PASSED  [ 50%]"
    const verbPassM = s.match(/^(.+?)\s+PASSED\s/);
    const verbFailM = s.match(/^(.+?)\s+FAILED\s/);
    const verbErrM = s.match(/^(.+?)\s+ERROR\s/);
    // Short-summary format:   "PASSED tests/path.py::..."
    const passM = !verbPassM ? s.match(/^PASSED (.+?)(?:\s|$)/) : null;
    const failM = !verbFailM ? s.match(/^FAILED (.+?)(?:\s|$)/) : null;
    const errM = !verbErrM ? s.match(/^ERROR  (.+?)(?:\s|$)/) : null;
    if (verbPassM) markTest(verbPassM[1].split(' - ')[0].trim(), '✅');
    else if (passM) markTest(passM[1].split(' - ')[0].trim(), '✅');
    if (verbFailM) markTest(verbFailM[1].split(' - ')[0].trim(), '❌');
    else if (failM) markTest(failM[1].split(' - ')[0].trim(), '❌');
    if (verbErrM) markTest(verbErrM[1].split(' - ')[0].trim(), '🔴');
    else if (errM) markTest(errM[1].split(' - ')[0].trim(), '🔴');

    // Progress from passed+failed+skipped vs total
    setStats(prev => {
      const done = prev.passed + prev.failed + prev.skipped;
      if (prev.total > 0) setProgress(Math.round(done / prev.total * 100));
      return prev;
    });
  }, []);

  const markTest = (rawId: string, icon: TestStatus[string]) => {
    setTestStatus(prev => ({ ...prev, [rawId]: icon }));
  };

  // ── Stop ───────────────────────────────────────────────────────────────────
  const stop = useCallback(async () => {
    await fetch(`${PANEL_API}/api/stop`, { method: 'POST' }).catch(() => { });
    setLines(prev => [...prev, '\n\x1b[33m⏹  Run stopped by user.\x1b[0m\n']);
  }, []);

  // ── Selection helpers ──────────────────────────────────────────────────────
  const toggleTest = (id: string) => {
    setChecked(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const toggleAll = (val: boolean) => {
    const visible = visibleIds();
    setChecked(prev => {
      const next = new Set(prev);
      visible.forEach(id => val ? next.add(id) : next.delete(id));
      return next;
    });
  };

  const invert = () => {
    const visible = visibleIds();
    setChecked(prev => {
      const next = new Set(prev);
      visible.forEach(id => next.has(id) ? next.delete(id) : next.add(id));
      return next;
    });
  };

  const toggleFile = (file: string, val: boolean) => {
    const ids = allTests.filter(t => t.file === file).map(t => t.id);
    setChecked(prev => {
      const next = new Set(prev);
      ids.forEach(id => val ? next.add(id) : next.delete(id));
      return next;
    });
  };

  const toggleCls = (file: string, cls: string, val: boolean) => {
    const ids = allTests.filter(t => t.file === file && (t.cls || '__') === cls).map(t => t.id);
    setChecked(prev => {
      const next = new Set(prev);
      ids.forEach(id => val ? next.add(id) : next.delete(id));
      return next;
    });
  };

  // ── Derived ────────────────────────────────────────────────────────────────
  const visibleIds = () => {
    const q = query.toLowerCase();
    return allTests.filter(t => !q || t.id.toLowerCase().includes(q)).map(t => t.id);
  };

  const filteredTests = (() => {
    if (!query) return allTests;
    const q = query.toLowerCase();
    return allTests.filter(t => t.id.toLowerCase().includes(q));
  })();

  const grouped = groupTests(filteredTests);
  const selectedCount = order.filter(id => checked.has(id)).length;

  // ── Drag-drop reorder ──────────────────────────────────────────────────────
  const onDragStart = (id: string) => { dragSrc.current = id; };
  const onDragOver = (e: React.DragEvent) => { e.preventDefault(); };
  const onDrop = (targetId: string) => {
    if (!dragSrc.current || dragSrc.current === targetId) return;
    setOrder(prev => {
      const arr = [...prev];
      const from = arr.indexOf(dragSrc.current!);
      const to = arr.indexOf(targetId);
      if (from < 0 || to < 0) return prev;
      arr.splice(from, 1);
      arr.splice(to, 0, dragSrc.current!);
      return arr;
    });
    dragSrc.current = null;
  };

  // ── Progress bar colour ────────────────────────────────────────────────────
  const progColor = verdict === 'fail' ? 'rgb(239, 68, 68)' : stats.failed > 0 ? 'rgb(239, 68, 68)' : 'hsl(var(--primary))';

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div className="flex flex-col h-screen bg-background text-foreground font-sans overflow-hidden">

      {/* ── Header ── */}
      <div className="bg-card border-b-2 border-border px-6 h-[64px] flex items-center gap-4 shrink-0 shadow-sm relative z-20">
        <div className="bg-primary/10 p-2.5 rounded-xl text-primary">
          <BrainCircuit className="w-5 h-5" />
        </div>
        <div className="flex flex-col">
          <span className="font-black text-xs tracking-[0.2em] text-primary uppercase leading-none mb-1">
            LearnIQ
          </span>
          <span className="font-bold text-sm tracking-tight text-foreground/80 uppercase">
            Curriculum Assessment Engine
          </span>
        </div>

        <div className="h-8 w-px bg-border mx-2" />

        {/* Status indicator */}
        {running ? (
          <div className="flex items-center gap-2 px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-primary/10 text-primary border border-primary/20 animate-pulse">
            <Spinner /> Validating Units...
          </div>
        ) : verdict === 'pass' ? (
          <div className="flex items-center gap-2 px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
            <CheckCircle2 className="w-3.5 h-3.5" /> High Mastery
          </div>
        ) : verdict === 'fail' ? (
          <div className="flex items-center gap-2 px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-red-500/10 text-red-500 border border-red-500/20">
            <XCircle className="w-3.5 h-3.5" /> Review Required
          </div>
        ) : (
          <div className="flex items-center gap-2 px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-foreground/5 text-foreground/40 border border-border">
            <Clock className="w-3.5 h-3.5" /> Engine Standby
          </div>
        )}

        {elapsed && running && (
          <div className="flex items-center gap-2 px-3 py-1 bg-foreground/[0.03] border border-border rounded-lg ml-2">
            <Timer className="w-3 h-3 text-foreground/40" />
            <span className="text-[11px] font-bold text-foreground/60 font-mono tracking-tighter">{elapsed}</span>
          </div>
        )}

        {/* System connectivity */}
        <div className="ml-auto flex items-center gap-4">
          <div className="flex flex-col items-end">
            <span className="text-[9px] font-black uppercase tracking-widest text-foreground/30 mb-0.5">Assessment Cluster</span>
            <div className="flex items-center gap-2">
              {panelReady === null && <span className="text-[10px] font-bold text-foreground/30 italic">Synchronizing...</span>}
              {panelReady === true && (
                <span className="flex items-center gap-1.5 text-[10px] font-black uppercase text-emerald-500">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" />
                  Node Online
                </span>
              )}
              {panelReady === false && (
                <span className="flex items-center gap-1.5 text-[10px] font-black uppercase text-red-500">
                  <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
                  Engine Offline
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── Body ── */}
      <div className="flex flex-1 overflow-hidden relative">

        {/* ── Sidebar ── */}
        <aside className="w-[320px] bg-background border-r-2 border-border flex flex-col overflow-hidden shrink-0 z-10">
          <div className="p-4 border-b-2 border-border bg-card/30 shrink-0">
            <div className="flex items-center justify-between mb-3 px-1">
              <span className="text-[10px] font-black uppercase tracking-[0.2em] text-foreground/40">
                Course Syllabus
              </span>
              <div className="bg-primary/5 px-2 py-0.5 rounded border border-primary/10">
                <span className="text-[10px] font-bold text-primary">
                  {selectedCount} Assessment{selectedCount !== 1 ? 's' : ''} Active
                </span>
              </div>
            </div>
            {/* Search */}
            <div className="relative group/search">
              <input
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Find lab activity..."
                className="w-full bg-card border border-border rounded-xl text-foreground pl-10 pr-4 py-2.5 text-xs outline-none focus:border-primary/50 focus:ring-4 focus:ring-primary/5 transition-all placeholder:text-foreground/20"
              />
              <Rocket className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground/20 group-focus-within/search:text-primary transition-colors" />
            </div>
            {/* Batch actions */}
            <div className="grid grid-cols-4 gap-1.5 mt-4">
              {[
                { label: 'All', icon: CheckCircle2, action: () => toggleAll(true) },
                { label: 'None', icon: XCircle, action: () => toggleAll(false) },
                { label: 'Rev', icon: RefreshCw, action: invert },
                { label: 'Sync', icon: History, action: loadTests },
              ].map(btn => (
                <button
                  key={btn.label}
                  onClick={btn.action}
                  className="flex flex-col items-center justify-center p-2 rounded-xl border border-border bg-card text-foreground/40 hover:text-primary hover:border-primary/30 hover:bg-primary/5 transition-all group"
                  title={btn.label}
                >
                  <btn.icon className="w-3.5 h-3.5 mb-1 group-hover:scale-110 transition-transform" />
                  <span className="text-[9px] font-black uppercase tracking-widest">{btn.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-y-auto flex-1 p-3 space-y-4">
            {allTests.length === 0 && (
              <div className="p-8 text-center">
                <div className="w-12 h-12 rounded-full bg-foreground/5 flex items-center justify-center mx-auto mb-4 border border-border border-dashed">
                  <Terminal className="w-6 h-6 text-foreground/20" />
                </div>
                <p className="text-xs text-foreground/40 font-bold uppercase tracking-widest">
                  {panelReady === false ? 'Connectivity Lost' : 'Loading Syllabus...'}
                </p>
              </div>
            )}

            {Object.entries(grouped).map(([file, classes]) => {
              const shortFile = file.replace('tests/', '').replace('.py', '');
              const fileIds = allTests.filter(t => t.file === file).map(t => t.id);
              const allFileChecked = fileIds.every(id => checked.has(id));
              const isCollapsed = collapsed.has(file);

              return (
                <div key={file} className="bg-card/30 rounded-2xl border border-border/40 overflow-hidden">
                  <div
                    className="flex items-center gap-3 p-3 cursor-pointer hover:bg-foreground/[0.02] transition-colors"
                    onClick={() => setCollapsed(prev => {
                      const s = new Set(prev);
                      s.has(file) ? s.delete(file) : s.add(file);
                      return s;
                    })}
                  >
                    <div className={`p-1 rounded bg-primary/10 text-primary transition-transform duration-300 ${!isCollapsed ? 'rotate-90' : ''}`}>
                      <ChevronRight className="w-3" />
                    </div>
                    <input
                      type="checkbox" checked={allFileChecked}
                      className="w-4 h-4 rounded border-border text-primary focus:ring-primary bg-background cursor-pointer"
                      onClick={e => e.stopPropagation()}
                      onChange={e => toggleFile(file, e.target.checked)}
                    />
                    <div className="flex flex-col min-w-0">
                      <span className="text-[10px] font-black text-primary uppercase tracking-widest leading-none mb-1">Module</span>
                      <span className="text-xs font-bold text-foreground truncate uppercase tracking-tight" title={file}>{shortFile}</span>
                    </div>
                  </div>

                  {!isCollapsed && Object.entries(classes).map(([cls, clsTests]) => {
                    const clsIds = clsTests.map(t => t.id);
                    const allClsChecked = clsIds.every(id => checked.has(id));

                    return (
                      <div key={cls} className="border-t border-border/50 bg-foreground/[0.01]">
                        {cls !== '__' && (
                          <div className="flex items-center gap-2 px-4 py-2 bg-amber-500/5">
                            <input
                              type="checkbox" checked={allClsChecked}
                              className="w-3.5 h-3.5 rounded border-border text-amber-500 focus:ring-amber-500 bg-background cursor-pointer"
                              onChange={e => toggleCls(file, cls, e.target.checked)}
                            />
                            <span className="text-[10px] font-black text-amber-500 uppercase tracking-tighter">
                              Lecture: {cls}
                            </span>
                          </div>
                        )}
                        <div className="p-2 space-y-1">
                          {order
                            .filter(id => clsTests.some(t => t.id === id))
                            .map(id => {
                              const t = clsTests.find(x => x.id === id)!;
                              const icon = testStatus[t.id] ?? '';

                              return (
                                <div
                                  key={id}
                                  draggable
                                  onDragStart={() => onDragStart(t.id)}
                                  onDragOver={onDragOver}
                                  onDrop={() => onDrop(t.id)}
                                  className="flex items-center gap-3 px-3 py-2 rounded-xl cursor-grab active:cursor-grabbing hover:bg-foreground/[0.04] group transition-all"
                                >
                                  <div className="text-foreground/10 group-hover:text-foreground/20">
                                    <Menu className="w-3 h-3" />
                                  </div>
                                  <input
                                    type="checkbox" checked={checked.has(t.id)}
                                    className="w-4 h-4 rounded border-border text-primary focus:ring-primary bg-background cursor-pointer"
                                    onChange={() => toggleTest(t.id)}
                                  />
                                  <span className="text-[11px] font-medium text-foreground/60 truncate flex-1 leading-none pt-0.5" title={t.fn}>
                                    {t.fn.replace(/_/g, ' ')}
                                  </span>
                                  {icon && <span className="text-xs drop-shadow-sm">{icon}</span>}
                                </div>
                              );
                            })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </aside>

        {/* ── Right panel ── */}
        <div className="flex-1 flex flex-col overflow-hidden bg-background">

          {/* Controls */}
          <div className="bg-card border-b-2 border-border p-3 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2">
              <button
                onClick={run}
                disabled={running || panelReady === false}
                className={`group flex items-center gap-2 px-6 py-2.5 rounded-2xl text-[11px] font-black uppercase tracking-[0.2em] transition-all ${running || panelReady === false ? 'bg-foreground/5 text-muted-foreground/30' : 'bg-primary text-primary-foreground shadow-xl shadow-primary/20 hover:scale-[1.02] active:scale-[0.98]'}`}
              >
                <Play className={`w-3.5 h-3.5 fill-current ${running ? 'animate-pulse' : ''}`} />
                Initiate Assessment
              </button>
              <button
                onClick={stop}
                disabled={!running}
                className={`flex items-center gap-2 px-6 py-2.5 rounded-2xl text-[11px] font-black uppercase tracking-[0.2em] transition-all ${!running ? 'bg-foreground/5 text-muted-foreground/30' : 'bg-red-500 text-white shadow-xl shadow-red-500/20 hover:scale-[1.02] active:scale-[0.98]'}`}
              >
                <XCircle className="w-3.5 h-3.5" />
                Terminate
              </button>
            </div>

            <div className="flex items-center gap-4">
              {/* Performance Profile */}
              <div className="flex items-center gap-2 bg-foreground/5 p-1 rounded-2xl border border-border">
                {SPEEDS.map(s => (
                  <button
                    key={s.label}
                    onClick={() => setSpeed(s)}
                    className={`px-4 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${speed.ms === s.ms ? 'bg-primary text-white shadow-lg' : 'text-foreground/40 hover:text-foreground'}`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              <div className="h-6 w-px bg-border" />

              {/* View options */}
              <button
                onClick={() => setHeadless(h => !h)}
                className="flex items-center gap-3 px-4 py-2 rounded-xl hover:bg-foreground/5 transition-all group border border-transparent hover:border-border"
              >
                <span className="text-[10px] font-black uppercase tracking-[0.2em] text-foreground/40 group-hover:text-foreground">Virtual Lab</span>
                <div className={`w-9 h-5 rounded-full relative transition-colors ${headless ? 'bg-primary' : 'bg-foreground/20'}`}>
                  <div className={`absolute top-1 w-3 h-3 rounded-full bg-white transition-all ${headless ? 'left-[20px]' : 'left-[4px]'}`} />
                </div>
              </button>
            </div>
          </div>

          {/* Progress Indicator */}
          <div className="h-1 bg-foreground/5 shrink-0 relative overflow-hidden">
            <div
              className="h-full transition-all duration-500 ease-out"
              style={{
                width: `${progress}%`,
                background: progColor,
                boxShadow: `0 0 10px ${progColor}44`
              }}
            />
          </div>

          {/* Navigation Tabs */}
          <div className="flex px-6 border-b-2 border-border bg-card/30 shrink-0">
            {(['terminal', 'results'] as const).map(tab => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`relative px-8 py-4 text-[11px] font-black uppercase tracking-[0.2em] transition-all ${activeTab === tab ? 'text-primary' : 'text-foreground/30 hover:text-foreground'}`}
              >
                <div className="flex items-center gap-3">
                  {tab === 'terminal' ? <Terminal className="w-3.5 h-3.5" /> : <Trophy className="w-3.5 h-3.5" />}
                  {tab === 'results' ? (
                    <span className="flex items-center gap-3">
                      Assessment Report
                      {(stats.passed + stats.failed + stats.skipped) > 0 && (
                        <span className={`px-2 py-0.5 rounded-full text-[9px] border font-black ${stats.failed > 0 ? 'bg-red-500/10 text-red-500 border-red-500/20' : 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20'}`}>
                          {stats.passed} / {(stats.passed + stats.failed + stats.skipped)} Score
                        </span>
                      )}
                    </span>
                  ) : 'Execution Logs'}
                </div>
                {activeTab === tab && (
                  <motion.div layoutId="tab-active" className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary" />
                )}
              </button>
            ))}
          </div>

          {/* Content Pane */}
          <div className="flex-1 min-h-0 relative p-6">
            {/* Log Stream */}
            <div
              ref={termRef}
              className={`absolute inset-0 overflow-y-auto p-8 font-mono text-[13px] leading-relaxed transition-opacity duration-300 ${activeTab === 'terminal' ? 'opacity-100 block' : 'opacity-0 hidden'}`}
              style={{ background: 'var(--terminal-bg, #0a0a0b)', boxShadow: 'inset 0 0 40px rgba(0,0,0,0.5)' }}
            >
              {lines.map((raw, i) => {
                const col = lineClass(raw);
                return (
                  <div key={i} style={{ color: col || undefined, minHeight: '1.4em' }} className="flex gap-4 group/line">
                    <span className="opacity-10 shrink-0 select-none text-[10px] w-6 group-hover/line:opacity-30 transition-opacity">{i + 1}</span>
                    <div className="flex-1 whitespace-pre-wrap break-all">{ansiToSpans(raw)}</div>
                  </div>
                );
              })}
            </div>

            {/* Assessment Dashboard */}
            {activeTab === 'results' && (
              <div className="absolute inset-0 overflow-y-auto p-8 space-y-12 animate-fade-in-up">
                {/* Performance Metrics */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                  {([
                    { label: 'Units Mastered', count: stats.passed, icon: CheckCircle2, color: 'text-emerald-500', bg: 'bg-emerald-500/5', border: 'border-emerald-500/10' },
                    { label: 'Needs Review', count: stats.failed, icon: XCircle, color: 'text-red-500', bg: 'bg-red-500/5', border: 'border-red-500/10' },
                    { label: 'Course Progress', count: progress + '%', icon: Zap, color: 'text-primary', bg: 'bg-primary/5', border: 'border-primary/10' },
                    {
                      label: 'Total Scope', count: stats.total || order.filter(id => checked.has(id)).length,
                      icon: BookOpen, color: 'text-foreground/60', bg: 'bg-foreground/5', border: 'border-border'
                    },
                  ]).map(card => (
                    <div key={card.label} className={`group p-8 rounded-[2rem] border ${card.border} ${card.bg} flex flex-col items-center text-center transition-all hover:scale-[1.02] hover:shadow-2xl hover:shadow-primary/5`}>
                      <div className={`w-12 h-12 rounded-2xl ${card.bg} border ${card.border} flex items-center justify-center mb-4 group-hover:scale-110 transition-transform`}>
                        <card.icon className={`w-6 h-6 ${card.color}`} />
                      </div>
                      <span className={`text-3xl font-black ${card.color} tracking-tighter mb-1`}>{card.count}</span>
                      <span className="text-[10px] font-black uppercase tracking-[0.2em] opacity-40">{card.label}</span>
                    </div>
                  ))}
                </div>

                {/* Status Breakdown */}
                <div className="space-y-10">
                  {([
                    { label: 'Successfully Mastered', status: '✅' as const, color: 'text-emerald-500', emptyMsg: 'No units mastered yet.', badge: 'Validated' },
                    { label: 'Critical Deviations', status: '❌' as const, color: 'text-red-500', emptyMsg: 'No critical failures detected.', badge: 'Failed' },
                    { label: 'System Faults', status: '🔴' as const, color: 'text-red-400', emptyMsg: 'Engine running smoothly.', badge: 'Error' },
                  ]).map(({ label, status, color, emptyMsg, badge }) => {
                    const matched = allTests.filter(t => testStatus[t.id] === status);
                    if (matched.length === 0 && !emptyMsg) return null;

                    return (
                      <div key={label} className="space-y-6">
                        <div className={`flex items-center gap-4 text-[12px] font-black uppercase tracking-[0.25em] ${color}`}>
                          <div className="h-px flex-1 bg-current opacity-10" />
                          <span>{label}</span>
                          <span className="px-3 py-1 rounded-full bg-foreground/5 border border-border text-[10px]">{matched.length}</span>
                          <div className="h-px flex-1 bg-current opacity-10" />
                        </div>
                        {matched.length === 0 ? (
                          <div className="text-center py-10 rounded-3xl border border-border border-dashed bg-foreground/[0.01]">
                            <p className="text-xs text-foreground/20 font-bold uppercase tracking-widest">{emptyMsg}</p>
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            {matched.map(t => (
                              <div key={t.id} className="p-4 rounded-2xl bg-card border border-border hover:border-primary/40 hover:shadow-lg transition-all flex flex-col gap-3 group">
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center gap-2">
                                    <div className={`w-2 h-2 rounded-full ${color} animate-pulse`} />
                                    <span className={`text-[10px] font-black uppercase tracking-widest ${color}`}>{badge}</span>
                                  </div>
                                  <span className="text-[9px] font-bold text-foreground/20 font-mono">ID: {t.id.slice(0, 8)}</span>
                                </div>
                                <div className="flex flex-col gap-1">
                                  <span className="text-[10px] font-black text-primary uppercase tracking-tighter opacity-60">
                                    {t.file.replace('tests/', '').replace('.py', '')}
                                  </span>
                                  <span className="text-xs font-bold text-foreground group-hover:text-primary transition-colors">{t.fn.replace(/_/g, ' ')}</span>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

// ── Spinner ───────────────────────────────────────────────────────────────────
const Spinner: React.FC = () => (
  <div className="w-3 h-3 border-2 border-primary border-t-transparent rounded-full animate-spin" />
);

export default TestPanel;
