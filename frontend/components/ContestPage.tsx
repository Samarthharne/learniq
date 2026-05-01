import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { API_ENDPOINTS, apiRequest } from '../src/api';
import { socketService } from '../src/socket';
import { useAuth } from '../src/AuthContext';
import toast from 'react-hot-toast';
import Editor from '@monaco-editor/react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
    ChevronLeft, Trophy, Clock, CheckCircle2, XCircle, Minus,
    Zap, Users, RefreshCw, Lock, Play, CloudUpload, Terminal,
    LayoutPanelLeft, Code2, AlertTriangle, EyeOff, X, Film
} from 'lucide-react';
import CodePlayback from './CodePlayback';

// ── Helpers ────────────────────────────────────────────────────────────────────
const fmtCountdown = (secs: number) => {
    if (secs <= 0) return '00:00:00';
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = secs % 60;
    return [h, m, s].map(n => String(n).padStart(2, '0')).join(':');
};

const StatusBadge: React.FC<{ status: string }> = ({ status }) => {
    if (status === 'running') return (
        <span className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-green-500/20 text-green-400 border border-green-500/30">
            <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
            LIVE
        </span>
    );
    if (status === 'upcoming') return (
        <span className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-yellow-500/20 text-yellow-400 border border-yellow-500/30">
            <Clock className="w-3 h-3" />
            UPCOMING
        </span>
    );
    return (
        <span className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-foreground/10 text-foreground/50 border border-border">
            ENDED
        </span>
    );
};

const ProblemVerdict: React.FC<{ p: any }> = ({ p }) => {
    if (p.attempts === 0 || p.attempts === undefined) {
        return <span className="text-foreground/30 text-sm">—</span>;
    }
    if (p.is_solved) {
        return (
            <span className="flex items-center gap-1 text-green-400 text-sm font-semibold">
                <CheckCircle2 className="w-4 h-4" />
                Solved
            </span>
        );
    }
    return (
        <span className="flex items-center gap-1 text-foreground/50 text-sm">
            <XCircle className="w-4 h-4 text-red-400/70" />
            {p.best_score}/{p.points}
        </span>
    );
};

const LANG_STARTERS: Record<string, string> = {
    python: '# Write your solution here\n\n',
    cpp: '#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    \n    return 0;\n}\n',
    java: 'import java.util.*;\n\npublic class Solution {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        \n    }\n}\n',
};

// ── Local storage helpers for code persistence ────────────────────────────────
const codeStorageKey = (contestId: number, assignmentId: number, lang: string) =>
    `contest_${contestId}_problem_${assignmentId}_${lang}`;

const saveCode = (contestId: number, assignmentId: number, lang: string, code: string) => {
    try { localStorage.setItem(codeStorageKey(contestId, assignmentId, lang), code); } catch { /* quota */ }
};

const loadCode = (contestId: number, assignmentId: number, lang: string): string | null => {
    try { return localStorage.getItem(codeStorageKey(contestId, assignmentId, lang)); } catch { return null; }
};

// ── Replay helpers ────────────────────────────────────────────────────────────
const buildActivityBuckets = (
    events: Array<{ t: number; ins: number }>,
    durationMs: number,
    bucketMs = 30000
): number[] => {
    if (!events?.length || !durationMs) return [];
    const numBuckets = Math.max(1, Math.min(120, Math.ceil(durationMs / bucketMs)));
    const buckets = new Array(numBuckets).fill(0);
    for (const e of events) {
        const idx = Math.min(Math.floor(e.t / bucketMs), numBuckets - 1);
        buckets[idx] += e.ins;
    }
    return buckets;
};

const fmtDuration = (ms: number) => {
    if (!ms) return '—';
    const s = Math.round(ms / 1000);
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return m > 0 ? `${m}m ${sec}s` : `${sec}s`;
};

const SubmissionReplayCard: React.FC<{ sub: any; log: any; onWatchReplay?: (log: any, language: string) => void }> = ({ sub, log, onWatchReplay }) => {
    const [showPastes, setShowPastes] = useState(false);
    const [showCode, setShowCode] = useState(false);
    const buckets = log ? buildActivityBuckets(log.events, log.duration_ms) : [];
    const maxBucket = Math.max(...buckets, 1);
    const totalChars = log ? (log.events as Array<{ ins: number }>).reduce((s, e) => s + e.ins, 0) : 0;

    return (
        <div className="rounded-xl border border-border bg-foreground/[0.02] p-4">
            <div className="flex items-center gap-2 mb-3">
                <span className={`text-xs font-bold px-2 py-0.5 rounded-full
                    ${sub.verdict === 'Accepted' ? 'bg-green-500/20 text-green-400' : 'bg-red-500/10 text-red-400'}`}>
                    {sub.verdict}
                </span>
                <span className="text-xs text-foreground/40">{sub.score}/{sub.total_points} pts</span>
                <span className="text-xs text-foreground/30 ml-auto">{new Date(sub.submitted_at).toLocaleTimeString()}</span>
            </div>

            {log ? (
                <>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-foreground/50 mb-3">
                        <span>{totalChars.toLocaleString()} chars typed</span>
                        <span>Duration: {fmtDuration(log.duration_ms)}</span>
                        {log.tab_switches > 0 && (
                            <span className="flex items-center gap-1 text-orange-400 font-medium">
                                <AlertTriangle className="w-3 h-3" />
                                {log.tab_switches} tab switch{log.tab_switches !== 1 ? 'es' : ''}
                            </span>
                        )}
                        {log.pastes?.length > 0 && (
                            <span className="flex items-center gap-1 text-red-400 font-medium">
                                <AlertTriangle className="w-3 h-3" />
                                {log.pastes.length} suspicious paste{log.pastes.length !== 1 ? 's' : ''}
                            </span>
                        )}
                    </div>

                    {buckets.length > 0 && (
                        <div className="mb-3">
                            <div className="text-[10px] text-foreground/30 uppercase tracking-wider mb-1.5">Typing Activity</div>
                            <div className="flex items-end gap-px h-8">
                                {buckets.map((count, i) => (
                                    <div
                                        key={i}
                                        title={`${Math.round(i * 30)}s: ${count} chars`}
                                        className={`flex-1 min-w-[2px] rounded-sm ${count > 0 ? 'bg-primary/60 hover:bg-primary' : 'bg-foreground/5'}`}
                                        style={{ height: `${Math.max(4, Math.round((count / maxBucket) * 100))}%` }}
                                    />
                                ))}
                            </div>
                            <div className="flex justify-between text-[9px] text-foreground/20 mt-0.5">
                                <span>0s</span>
                                <span>{fmtDuration(log.duration_ms)}</span>
                            </div>
                        </div>
                    )}

                    {log.pastes?.length > 0 && (
                        <div>
                            <button
                                onClick={() => setShowPastes(v => !v)}
                                className="flex items-center gap-1.5 text-xs text-red-400 hover:text-red-300 transition-colors font-medium"
                            >
                                <AlertTriangle className="w-3.5 h-3.5" />
                                {log.pastes.length} Suspicious Paste{log.pastes.length !== 1 ? 's' : ''} Detected
                                <span className="text-foreground/30 ml-1">{showPastes ? '▲' : '▼'}</span>
                            </button>
                            {showPastes && (
                                <div className="mt-2 space-y-2">
                                    {log.pastes.map((paste: any, i: number) => (
                                        <div key={i} className="rounded-lg border border-red-500/20 bg-red-500/5 p-3">
                                            <div className="text-[10px] text-red-400/60 mb-1.5">
                                                at {fmtDuration(paste.t)} — {paste.text.length} chars inserted at once
                                            </div>
                                            <pre className="text-xs font-mono text-foreground/60 whitespace-pre-wrap break-all max-h-28 overflow-y-auto">{paste.text}</pre>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}
                </>
            ) : (
                <p className="text-xs text-foreground/30 italic">No replay data available for this submission</p>
            )}

            {/* Submitted code (expandable) */}
            {sub.code && (
                <div className="mt-3 border-t border-border pt-3 flex items-center gap-3">
                    <button
                        onClick={() => setShowCode(v => !v)}
                        className="flex items-center gap-1.5 text-xs text-primary hover:text-primary/80 transition-colors font-medium"
                    >
                        <Code2 className="w-3.5 h-3.5" />
                        {showCode ? 'Hide' : 'View'} Submitted Code
                        <span className="text-foreground/30 ml-1">{showCode ? '▲' : '▼'}</span>
                    </button>
                    {log?.snapshots?.length > 0 && onWatchReplay && (
                        <button
                            onClick={() => onWatchReplay(log, sub.language)}
                            className="flex items-center gap-1.5 text-xs text-emerald-400 hover:text-emerald-300 transition-colors font-medium ml-auto"
                        >
                            <Film className="w-3.5 h-3.5" />
                            Watch Replay
                        </button>
                    )}
                </div>
            )}
            {sub.code && showCode && (
                <pre className="mt-2 rounded-lg border border-border bg-foreground/5 p-3 text-xs font-mono text-foreground/70 whitespace-pre-wrap break-all max-h-64 overflow-y-auto">
                    {sub.code}
                </pre>
            )}
        </div>
    );
};

// ── Anti-cheat warning overlay (shared) ───────────────────────────────────────
const CheatWarningOverlay: React.FC<{ show: boolean; count: number; onDismiss: () => void }> = ({ show, count, onDismiss }) => {
    if (!show) return null;
    const banned = count >= TAB_SWITCH_BAN;
    return (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center">
            <div className="bg-background border border-red-500/40 rounded-2xl p-10 max-w-sm w-full text-center shadow-2xl">
                <div className="w-16 h-16 rounded-full bg-red-500/15 border border-red-500/30 flex items-center justify-center mx-auto mb-5">
                    <EyeOff className="w-8 h-8 text-red-400" />
                </div>
                <h2 className="text-xl font-black text-red-400 mb-2">Tab Switch Detected</h2>
                <p className="text-sm text-foreground/60 mb-1">
                    You navigated away from the contest.
                </p>
                <p className="text-xs text-foreground/40 mb-2">
                    Violations this session:{' '}
                    <span className="font-black text-red-400 text-sm">{count}</span>
                </p>
                {banned && (
                    <p className="text-xs font-bold text-red-400 mb-4 bg-red-500/10 rounded-lg px-3 py-2 border border-red-500/20">
                        Submission privileges revoked. Your activity has been flagged for review.
                    </p>
                )}
                {!banned && count >= TAB_SWITCH_WARN && (
                    <p className="text-xs font-medium text-orange-400 mb-4">
                        Warning: {TAB_SWITCH_BAN - count} more violation{TAB_SWITCH_BAN - count !== 1 ? 's' : ''} will block submissions.
                    </p>
                )}
                <button
                    onClick={onDismiss}
                    className="w-full py-2.5 bg-red-500 hover:bg-red-600 text-white rounded-xl font-bold transition-colors"
                >
                    Return to Contest
                </button>
            </div>
        </div>
    );
};

// ── Markdown renderer (minimal) ───────────────────────────────────────────────
const MarkdownContent: React.FC<{ content: string }> = ({ content }) => (
    <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
            h1: ({ children }) => <h1 className="text-xl font-bold text-foreground mt-6 mb-3">{children}</h1>,
            h2: ({ children }) => <h2 className="text-lg font-bold text-foreground mt-5 mb-2">{children}</h2>,
            h3: ({ children }) => <h3 className="text-base font-semibold text-foreground mt-4 mb-2">{children}</h3>,
            p: ({ children }) => <p className="text-foreground/70 leading-7 mb-4">{children}</p>,
            ul: ({ children }) => <ul className="list-disc list-inside text-foreground/70 mb-4 space-y-1">{children}</ul>,
            ol: ({ children }) => <ol className="list-decimal list-inside text-foreground/70 mb-4 space-y-1">{children}</ol>,
            code: ({ children, className }) => className
                ? <code className="block bg-foreground/5 rounded-lg p-4 text-sm font-mono overflow-x-auto mb-4 text-foreground/80">{children}</code>
                : <code className="bg-foreground/10 rounded px-1.5 py-0.5 text-sm font-mono text-foreground/80">{children}</code>,
            pre: ({ children }) => <>{children}</>,
            strong: ({ children }) => <strong className="font-bold text-foreground">{children}</strong>,
        }}
    >
        {content}
    </ReactMarkdown>
);

// ── Anti-cheat thresholds ──────────────────────────────────────────────────────
const TAB_SWITCH_WARN = 3;   // show escalated warning after this many
const TAB_SWITCH_BAN = 5;    // block submissions after this many

// ── Main Component ─────────────────────────────────────────────────────────────
const ContestPage: React.FC = () => {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const { user } = useAuth();
    const contestId = parseInt(id!);

    // Contest / overview state
    const [contest, setContest] = useState<any>(null);
    const [leaderboard, setLeaderboard] = useState<any[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [secondsLeft, setSecondsLeft] = useState(0);
    const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

    // Solve view state
    const [view, setView] = useState<'overview' | 'solve'>('overview');
    const [selectedProblem, setSelectedProblem] = useState<any>(null);
    const [assignment, setAssignment] = useState<any>(null);
    const [isLoadingProblem, setIsLoadingProblem] = useState(false);
    const [language, setLanguage] = useState('python');
    const [isRunning, setIsRunning] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [testResults, setTestResults] = useState<any[]>([]);
    const [submitVerdict, setSubmitVerdict] = useState<any>(null);
    const [showLeaderboard, setShowLeaderboard] = useState(false);
    const editorRef = useRef<any>(null);
    const codeRef = useRef<string>('');

    // Anti-cheat state
    const [tabSwitchCount, setTabSwitchCount] = useState(0);
    const tabSwitchCountRef = useRef(0);
    const [showCheatWarning, setShowCheatWarning] = useState(false);
    const cheatFiredRef = useRef(false); // prevent double-fire on blur+visibilitychange

    // Replay log (keystroke recording + code snapshots)
    const replayLogRef = useRef<{
        events: Array<{ t: number; ins: number; del: number }>;
        pastes: Array<{ t: number; text: string }>;
        snapshots: Array<{ t: number; c: string }>;
        startedAt: number;
        lastSnapshotCode: string;
    }>({ events: [], pastes: [], snapshots: [], startedAt: 0, lastSnapshotCode: '' });

    // Teacher replay modal
    const [replayModal, setReplayModal] = useState<{ student: any; subs: any[] } | null>(null);
    const [replayLoading, setReplayLoading] = useState(false);

    // Code playback modal
    const [showPlayback, setShowPlayback] = useState(false);
    const [playbackData, setPlaybackData] = useState<{ log: any; language: string } | null>(null);

    // Submit confirmation
    const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);

    // Handler refs for keyboard shortcuts (stable across re-renders)
    const handleRunRef = useRef<() => void>(() => { });
    const handleSubmitRef = useRef<() => void>(() => { });

    // ── Fetch contest ─────────────────────────────────────────────────────────
    const fetchContest = useCallback(async () => {
        try {
            const data = await apiRequest(API_ENDPOINTS.CONTESTS.GET(contestId));
            setContest(data.contest);
            const now = Date.now();
            const start = new Date(data.contest.start_time).getTime();
            const end = new Date(data.contest.end_time).getTime();
            if (data.contest.status === 'upcoming') {
                setSecondsLeft(Math.max(0, Math.round((start - now) / 1000)));
            } else if (data.contest.status === 'running') {
                setSecondsLeft(Math.max(0, Math.round((end - now) / 1000)));
            } else {
                setSecondsLeft(0);
            }
        } catch (err: any) {
            toast.error(err.message || 'Failed to load contest');
            navigate('/dashboard');
        }
    }, [contestId, navigate]);

    const fetchLeaderboard = useCallback(async () => {
        try {
            const data = await apiRequest(API_ENDPOINTS.CONTESTS.LEADERBOARD(contestId));
            setLeaderboard(data.leaderboard);
        } catch {
            // silently fail
        }
    }, [contestId]);

    useEffect(() => {
        const init = async () => {
            setIsLoading(true);
            await Promise.all([fetchContest(), fetchLeaderboard()]);
            setIsLoading(false);
        };
        init();
    }, [fetchContest, fetchLeaderboard]);

    // Countdown tick
    useEffect(() => {
        if (!contest) return;
        if (contest.status === 'ended') return;
        let hitZero = false;
        const timer = setInterval(() => {
            setSecondsLeft(prev => {
                if (prev <= 1) {
                    if (!hitZero) {
                        hitZero = true;
                        fetchContest();
                        fetchLeaderboard();
                    }
                    return 0;
                }
                return prev - 1;
            });
        }, 1000);
        // Periodic server time sync to prevent client drift (#5)
        const syncTimer = setInterval(async () => {
            try {
                const data = await apiRequest(API_ENDPOINTS.CONTESTS.GET(contestId));
                const now = Date.now();
                const end = new Date(data.contest.end_time).getTime();
                const start = new Date(data.contest.start_time).getTime();
                if (data.contest.status === 'running') {
                    setSecondsLeft(Math.max(0, Math.round((end - now) / 1000)));
                } else if (data.contest.status === 'upcoming') {
                    setSecondsLeft(Math.max(0, Math.round((start - now) / 1000)));
                } else {
                    setSecondsLeft(0);
                    setContest(data.contest);
                }
            } catch {
                // silently fail
            }
        }, 15000);
        return () => { clearInterval(timer); clearInterval(syncTimer); };
    }, [contest?.status, contestId, fetchContest, fetchLeaderboard]);

    // Socket.IO — join contest room + listen for leaderboard updates
    useEffect(() => {
        if (!user || !contestId) return;
        const socket = socketService.connect(user.id, user.role);
        socketService.joinContest(contestId);
        const onUpdate = () => { fetchLeaderboard(); };
        socket.on('leaderboard_updated', onUpdate);
        pollRef.current = setInterval(fetchLeaderboard, 15000);
        return () => {
            socket.off('leaderboard_updated', onUpdate);
            if (pollRef.current) clearInterval(pollRef.current);
            socketService.leaveContest(contestId);
        };
    }, [user, contestId, fetchLeaderboard]);

    // ── Anti-cheat: tab-switch detection + paste blocking ─────────────────────
    // Active on BOTH overview and solve views so tab-switches on the overview
    // page are caught the same way they are while solving a problem.
    useEffect(() => {
        if (contest?.status !== 'running' || user?.role === 'teacher') return;

        const onHide = () => {
            if (!cheatFiredRef.current) {
                cheatFiredRef.current = true;
                tabSwitchCountRef.current += 1;
                setTabSwitchCount(tabSwitchCountRef.current);
            }
        };
        const onShow = () => {
            if (cheatFiredRef.current) {
                cheatFiredRef.current = false;
                setShowCheatWarning(true);
            }
        };

        const onVisChange = () => { document.hidden ? onHide() : onShow(); };
        const onBlur = () => onHide();
        const onFocus = () => onShow();

        const blockClipboard = (e: ClipboardEvent) => {
            e.preventDefault();
            toast('Clipboard actions are disabled during contests.', { icon: '🚫', id: 'no-clipboard' });
        };

        const blockContextMenu = (e: MouseEvent) => e.preventDefault();

        document.addEventListener('visibilitychange', onVisChange);
        window.addEventListener('blur', onBlur);
        window.addEventListener('focus', onFocus);
        document.addEventListener('paste', blockClipboard);
        document.addEventListener('copy', blockClipboard);
        document.addEventListener('cut', blockClipboard);
        document.addEventListener('contextmenu', blockContextMenu);

        return () => {
            document.removeEventListener('visibilitychange', onVisChange);
            window.removeEventListener('blur', onBlur);
            window.removeEventListener('focus', onFocus);
            document.removeEventListener('paste', blockClipboard);
            document.removeEventListener('copy', blockClipboard);
            document.removeEventListener('cut', blockClipboard);
            document.removeEventListener('contextmenu', blockContextMenu);
        };
    }, [contest?.status, user?.role]);

    // ── Prevent accidental page close during contest ──────────────────────────
    useEffect(() => {
        if (contest?.status !== 'running' || user?.role === 'teacher') return;
        const handler = (e: BeforeUnloadEvent) => {
            e.preventDefault();
            // Persist code before unload
            if (selectedProblem && codeRef.current) {
                saveCode(contestId, selectedProblem.assignment_id, language, codeRef.current);
            }
        };
        window.addEventListener('beforeunload', handler);
        return () => window.removeEventListener('beforeunload', handler);
    }, [contest?.status, user?.role, selectedProblem, contestId, language]);

    // ── Auto-save code periodically ───────────────────────────────────────────
    useEffect(() => {
        if (!selectedProblem || contest?.status !== 'running') return;
        const interval = setInterval(() => {
            if (codeRef.current) {
                saveCode(contestId, selectedProblem.assignment_id, language, codeRef.current);
            }
        }, 5000);
        return () => clearInterval(interval);
    }, [selectedProblem, contestId, language, contest?.status]);

    // ── Graceful contest-end transition ───────────────────────────────────────
    useEffect(() => {
        if (contest?.status === 'ended' && view === 'solve') {
            toast('Contest has ended — submissions are now closed.', { icon: '🔒', duration: 8000 });
        }
    }, [contest?.status, view]);

    // ── Problem loading ───────────────────────────────────────────────────────
    const openProblem = useCallback(async (p: any) => {
        if (!contest) return;
        if (user?.role === 'teacher') return;
        if (contest.status !== 'running') {
            toast(contest.status === 'upcoming' ? "Contest hasn't started yet." : 'Contest has ended — submissions are closed.', {
                icon: contest.status === 'upcoming' ? '⏳' : '🔒',
            });
            return;
        }
        setSelectedProblem(p);
        setView('solve');
        setTestResults([]);
        setSubmitVerdict(null);
        setShowCheatWarning(false);
        cheatFiredRef.current = false;
        // Tab switch count is session-wide — do NOT reset on problem switch
        replayLogRef.current = { events: [], pastes: [], snapshots: [{ t: 0, c: codeRef.current }], startedAt: Date.now(), lastSnapshotCode: codeRef.current };
        setIsLoadingProblem(true);
        try {
            const data = await apiRequest(API_ENDPOINTS.ASSIGNMENTS.GET(p.assignment_id));
            setAssignment(data.assignment);
            const langs: string[] = data.assignment.allowed_languages || ['python'];
            const defaultLang = langs[0];
            setLanguage(defaultLang);
            // Restore persisted code, or fall back to starter
            const saved = loadCode(contestId, p.assignment_id, defaultLang);
            const code = saved ?? (LANG_STARTERS[defaultLang] ?? '');
            codeRef.current = code;
            if (editorRef.current) {
                editorRef.current.setValue(code);
            }
        } catch (err: any) {
            toast.error('Failed to load problem');
            setView('overview');
        } finally {
            setIsLoadingProblem(false);
        }
    }, [contest, user, contestId]);

    // When language changes, check for persisted code first, then fall back to starter
    const handleLanguageChange = (newLang: string) => {
        const currentCode = codeRef.current;
        const currentStarter = LANG_STARTERS[language] ?? '';
        const hasUserCode = currentCode.trim() && currentCode !== currentStarter;
        if (hasUserCode && !window.confirm('Switching language will reset your code. Continue?')) {
            return;
        }
        // Save current code before switching
        if (selectedProblem && currentCode) {
            saveCode(contestId, selectedProblem.assignment_id, language, currentCode);
        }
        setLanguage(newLang);
        const saved = selectedProblem ? loadCode(contestId, selectedProblem.assignment_id, newLang) : null;
        const code = saved ?? (LANG_STARTERS[newLang] ?? '');
        codeRef.current = code;
        replayLogRef.current = { events: [], pastes: [], snapshots: [{ t: 0, c: code }], startedAt: Date.now(), lastSnapshotCode: code };
        if (editorRef.current) {
            editorRef.current.setValue(code);
        }
    };

    // ── Run / Submit ──────────────────────────────────────────────────────────
    const handleRun = useCallback(async () => {
        if (!assignment || isRunning || isSubmitting) return;
        if (!codeRef.current.trim()) { toast.error('Write some code first'); return; }
        setIsRunning(true);
        setTestResults([]);
        setSubmitVerdict(null);
        try {
            const data = await apiRequest(API_ENDPOINTS.SUBMISSIONS.RUN, {
                method: 'POST',
                body: { assignment_id: assignment.id, code: codeRef.current, language, contest_id: contestId },
            });
            setTestResults(data.results || []);
        } catch (err: any) {
            toast.error(err.message || 'Run failed');
        } finally {
            setIsRunning(false);
        }
    }, [assignment, isRunning, isSubmitting, language]);

    const doSubmit = useCallback(async () => {
        if (!assignment || isRunning || isSubmitting) return;
        if (!codeRef.current.trim()) { toast.error('Write some code first'); return; }
        setShowSubmitConfirm(false);
        setIsSubmitting(true);
        setSubmitVerdict(null);
        setTestResults([]);
        try {
            // Take a final snapshot before submitting
            const log = replayLogRef.current;
            if (log.startedAt > 0) {
                const t = Date.now() - log.startedAt;
                if (codeRef.current !== log.lastSnapshotCode) {
                    log.snapshots.push({ t, c: codeRef.current });
                    log.lastSnapshotCode = codeRef.current;
                }
            }
            const replayLog = JSON.stringify({
                snapshots: log.snapshots,
                events: log.events,
                pastes: log.pastes,
                tab_switches: tabSwitchCountRef.current,
                language,
                duration_ms: log.startedAt > 0
                    ? Date.now() - log.startedAt
                    : 0,
            });
            const data = await apiRequest(API_ENDPOINTS.SUBMISSIONS.SUBMIT, {
                method: 'POST',
                body: { assignment_id: assignment.id, code: codeRef.current, language, contest_id: contestId, replay_log: replayLog },
            });
            const sub = data.submission;
            setSubmitVerdict(sub);
            if (sub.verdict === 'Accepted') {
                toast.success('Accepted!', { position: 'bottom-right' });
            } else {
                toast.error(sub.verdict || 'Wrong Answer', { position: 'bottom-right' });
            }
            // Refresh contest data so problem status + leaderboard update
            fetchContest();
            fetchLeaderboard();
        } catch (err: any) {
            const msg = err.message || 'Submission failed';
            if (msg.includes('Compilation Error') || msg.includes('compilation')) {
                setSubmitVerdict({ verdict: 'Compilation Error', score: 0 });
                toast.error('Compilation Error', { position: 'bottom-right' });
            } else {
                toast.error(msg, { position: 'bottom-right' });
            }
        } finally {
            setIsSubmitting(false);
        }
    }, [assignment, isRunning, isSubmitting, language, contestId, fetchContest, fetchLeaderboard]);

    const handleSubmit = useCallback(() => {
        if (!assignment || isRunning || isSubmitting) return;
        if (!codeRef.current.trim()) { toast.error('Write some code first'); return; }
        if (contest?.status === 'ended') {
            toast.error('Contest has ended — submissions are closed.', { duration: 5000 });
            return;
        }
        if (tabSwitchCountRef.current >= TAB_SWITCH_BAN) {
            toast.error(`Submissions blocked: too many tab switches (${tabSwitchCountRef.current})`, { duration: 5000 });
            return;
        }
        setShowSubmitConfirm(true);
    }, [assignment, isRunning, isSubmitting, contest?.status]);

    // Keep refs in sync for keyboard shortcuts
    handleRunRef.current = handleRun;
    handleSubmitRef.current = handleSubmit;

    // ── Teacher replay modal ──────────────────────────────────────────────────
    const openReplayModal = useCallback(async (student: any) => {
        setReplayLoading(true);
        setReplayModal({ student, subs: [] });
        try {
            const data = await apiRequest(
                API_ENDPOINTS.CONTESTS.STUDENT_SUBMISSIONS(contestId, student.student_id)
            );
            setReplayModal({ student, subs: data.submissions });
        } catch (err: any) {
            toast.error('Failed to load submissions');
            setReplayModal(null);
        } finally {
            setReplayLoading(false);
        }
    }, [contestId]);

    // ── Derived values (must be before any early returns — hooks follow below) ──
    const myRow = leaderboard.find(r => r.student_id === user?.id);
    const problemLabels = contest?.problems?.map((p: any) => p.label) || [];
    const sampleCases = assignment?.test_cases?.filter((tc: any) => tc.is_sample) || [];

    // ── Shared header (plain JSX — NOT a function component, to avoid remounting children) ──
    const headerJsx = useMemo(() => (
        <div className="sticky top-0 z-10 bg-background/95 backdrop-blur border-b border-border px-4 py-2.5 flex items-center gap-3">
            <button
                onClick={() => view === 'solve' ? setView('overview') : navigate('/dashboard')}
                className="p-2 rounded-xl hover:bg-foreground/10 transition-colors text-foreground/70 hover:text-foreground shrink-0"
            >
                <ChevronLeft className="w-5 h-5" />
            </button>

            {view === 'solve' ? (
                /* Problem navigator pills */
                <div className="flex items-center gap-1 shrink-0">
                    {(contest?.problems || []).map((p: any) => (
                        <button
                            key={p.id}
                            onClick={() => openProblem(p)}
                            title={p.title}
                            className={`w-8 h-8 rounded-lg text-xs font-black transition-colors
                                ${p.id === selectedProblem?.id
                                    ? 'bg-primary text-white shadow-lg shadow-primary/30'
                                    : p.is_solved
                                        ? 'bg-green-500/20 text-green-400 border border-green-500/40 hover:bg-green-500/30'
                                        : 'bg-foreground/10 text-foreground/60 hover:bg-foreground/20'
                                }`}
                        >
                            {p.label}
                        </button>
                    ))}
                </div>
            ) : (
                <div className="min-w-0">
                    <h1 className="font-black text-base truncate">{contest?.title}</h1>
                    {contest?.description && (
                        <p className="text-xs text-foreground/50 truncate">{contest?.description}</p>
                    )}
                </div>
            )}

            <div className="flex-1 min-w-0">
                {view === 'solve' && selectedProblem && (
                    <span className="text-sm font-bold text-foreground/70 truncate block">
                        {selectedProblem.label}. {selectedProblem.title}
                    </span>
                )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
                {/* Persistent tab-switch counter badge */}
                {tabSwitchCount > 0 && user?.role !== 'teacher' && (
                    <div className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold border
                        ${tabSwitchCount >= TAB_SWITCH_BAN
                            ? 'bg-red-500/15 border-red-500/30 text-red-400'
                            : tabSwitchCount >= TAB_SWITCH_WARN
                                ? 'bg-orange-500/15 border-orange-500/30 text-orange-400'
                                : 'bg-foreground/5 border-border text-foreground/40'}`}
                        title={`${tabSwitchCount} tab switch${tabSwitchCount !== 1 ? 'es' : ''} detected`}
                    >
                        <AlertTriangle className="w-3 h-3" />
                        {tabSwitchCount}
                    </div>
                )}
                {view === 'solve' && (
                    <button
                        onClick={() => setShowLeaderboard(v => !v)}
                        className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-colors
                            ${showLeaderboard ? 'bg-primary/10 border-primary/30 text-primary' : 'bg-foreground/5 border-border text-foreground/50 hover:text-foreground'}`}
                    >
                        <Trophy className="w-3.5 h-3.5" />
                        Board
                    </button>
                )}
                <StatusBadge status={contest?.status ?? ''} />
                {contest?.status !== 'ended' && (
                    <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-foreground/5 border border-border font-mono text-sm font-bold
                        ${secondsLeft <= 300 && secondsLeft > 0 ? 'text-red-400 border-red-500/30 animate-pulse' : ''}`}>
                        <Clock className="w-3.5 h-3.5 text-primary" />
                        {fmtCountdown(secondsLeft)}
                    </div>
                )}
            </div>
        </div>
    ), [view, contest, selectedProblem, showLeaderboard, secondsLeft, tabSwitchCount, openProblem, navigate]);

    // ── Loading ───────────────────────────────────────────────────────────────
    if (isLoading) {
        return (
            <div className="flex items-center justify-center min-h-screen bg-background">
                <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
            </div>
        );
    }

    if (!contest) return null;

    // ── Overview (problem list + leaderboard) ─────────────────────────────────
    if (view === 'overview') {
        return (
            <div className="min-h-screen bg-background text-foreground flex flex-col relative">
                <CheatWarningOverlay show={showCheatWarning} count={tabSwitchCount} onDismiss={() => setShowCheatWarning(false)} />
                {headerJsx}
                <div className="flex-1 flex flex-col lg:flex-row gap-0 lg:gap-6 p-4 lg:p-6 max-w-7xl mx-auto w-full">
                    {/* Problems Panel */}
                    <div className="lg:w-80 shrink-0 mb-6 lg:mb-0">
                        <div className="flex items-center gap-2 mb-3">
                            <Zap className="w-4 h-4 text-primary" />
                            <h2 className="font-bold text-sm uppercase tracking-wide text-foreground/70">Problems</h2>
                            <span className="ml-auto text-xs text-foreground/40">{contest.problems?.length || 0} total</span>
                        </div>
                        <div className="space-y-2">
                            {(contest.problems || []).map((p: any) => (
                                <button
                                    key={p.id}
                                    onClick={() => openProblem(p)}
                                    disabled={contest.status === 'ended' || user?.role === 'teacher'}
                                    className={`
                                        w-full text-left p-4 rounded-2xl border transition-all group
                                        ${contest.status === 'ended' || user?.role === 'teacher'
                                            ? 'border-border bg-foreground/[0.02] cursor-default'
                                            : 'border-border bg-foreground/[0.02] hover:bg-foreground/[0.05] hover:border-primary/30 cursor-pointer'}
                                        ${p.is_solved ? 'border-green-500/30 bg-green-500/5' : ''}
                                    `}
                                >
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="flex items-center gap-2">
                                            <span className={`
                                                w-8 h-8 rounded-lg flex items-center justify-center text-sm font-black shrink-0
                                                ${p.is_solved ? 'bg-green-500/20 text-green-400' : 'bg-foreground/10 text-foreground/70'}
                                            `}>
                                                {p.label}
                                            </span>
                                            <div>
                                                <div className="font-semibold text-sm leading-tight">{p.title}</div>
                                                <div className="text-xs text-foreground/40 mt-0.5">{p.points} pts</div>
                                            </div>
                                        </div>
                                        {contest.status === 'ended' && (
                                            <Lock className="w-4 h-4 text-foreground/20 shrink-0 mt-1" />
                                        )}
                                    </div>
                                    <div className="mt-2 pl-10">
                                        <ProblemVerdict p={p} />
                                        {(p.attempts ?? 0) > 0 && (
                                            <span className="text-xs text-foreground/30 ml-2">
                                                {p.attempts} attempt{p.attempts !== 1 ? 's' : ''}
                                            </span>
                                        )}
                                    </div>
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Leaderboard Panel */}
                    <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-3">
                            <Trophy className="w-4 h-4 text-yellow-400" />
                            <h2 className="font-bold text-sm uppercase tracking-wide text-foreground/70">Leaderboard</h2>
                            <span className="ml-auto flex items-center gap-1 text-xs text-foreground/40">
                                <Users className="w-3 h-3" />
                                {leaderboard.length}
                            </span>
                            <button
                                onClick={() => fetchLeaderboard()}
                                className="p-1.5 rounded-lg hover:bg-foreground/10 transition-colors text-foreground/40 hover:text-foreground"
                                title="Refresh leaderboard"
                            >
                                <RefreshCw className="w-3.5 h-3.5" />
                            </button>
                        </div>

                        {user?.role === 'teacher' && leaderboard.length > 0 && (
                            <p className="text-xs text-foreground/30 mb-2 text-right">
                                Click a row to view submission replay
                            </p>
                        )}
                        {leaderboard.length === 0 ? (
                            <div className="flex flex-col items-center justify-center py-16 text-foreground/30">
                                <Trophy className="w-12 h-12 mb-3 opacity-20" />
                                <p className="font-medium">No submissions yet</p>
                                <p className="text-sm mt-1">Be the first to submit!</p>
                            </div>
                        ) : (
                            <div className="rounded-2xl border border-border overflow-hidden">
                                <div className="grid gap-2 px-4 py-2 bg-foreground/[0.03] border-b border-border text-xs font-bold text-foreground/40 uppercase tracking-wide"
                                    style={{ gridTemplateColumns: `3rem 1fr 6rem ${problemLabels.map(() => '3rem').join(' ')}` }}>
                                    <div>#</div>
                                    <div>Student</div>
                                    <div className="text-right">Score</div>
                                    {problemLabels.map((label: string) => (
                                        <div key={label} className="text-center">{label}</div>
                                    ))}
                                </div>
                                {leaderboard.map((row: any) => {
                                    const isMe = row.student_id === user?.id;
                                    const isTeacher = user?.role === 'teacher';
                                    return (
                                        <div
                                            key={row.student_id}
                                            onClick={() => isTeacher && openReplayModal(row)}
                                            className={`
                                                grid gap-2 px-4 py-3 border-b border-border last:border-0 items-center transition-colors
                                                ${isMe ? 'bg-primary/5 border-l-2 border-l-primary' : 'hover:bg-foreground/[0.05]'}
                                                ${isTeacher ? 'cursor-pointer' : ''}
                                            `}
                                            style={{ gridTemplateColumns: `3rem 1fr 6rem ${row.problems.map(() => '3rem').join(' ')}` }}
                                        >
                                            <div className={`text-sm font-black ${row.rank === 1 ? 'text-yellow-400' : row.rank === 2 ? 'text-slate-300' : row.rank === 3 ? 'text-amber-600' : 'text-foreground/40'}`}>
                                                {row.rank === 1 ? '🥇' : row.rank === 2 ? '🥈' : row.rank === 3 ? '🥉' : `#${row.rank}`}
                                            </div>
                                            <div className="flex items-center gap-2 min-w-0">
                                                {row.avatar_url ? (
                                                    <img src={row.avatar_url} alt="" className="w-6 h-6 rounded-full shrink-0" />
                                                ) : (
                                                    <div className="w-6 h-6 rounded-full bg-primary/20 text-primary text-xs font-bold flex items-center justify-center shrink-0">
                                                        {row.student_name[0]}
                                                    </div>
                                                )}
                                                <span className={`text-sm font-semibold truncate ${isMe ? 'text-primary' : ''}`}>
                                                    {row.student_name}{isMe && ' (you)'}
                                                </span>
                                            </div>
                                            <div className="text-right">
                                                <span className="text-sm font-black text-foreground">{row.total_score}</span>
                                                <span className="text-xs text-foreground/30">/{row.total_possible}</span>
                                            </div>
                                            {row.problems.map((p: any) => (
                                                <div key={p.label} className="flex items-center justify-center">
                                                    {p.attempts === 0 ? (
                                                        <Minus className="w-3 h-3 text-foreground/20" />
                                                    ) : p.is_solved ? (
                                                        <CheckCircle2 className="w-4 h-4 text-green-400" />
                                                    ) : (
                                                        <span className="text-xs text-foreground/40 font-mono">{p.best_score}</span>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                    );
                                })}
                            </div>
                        )}

                        {myRow && (
                            <div className="mt-4 p-3 rounded-xl border border-primary/20 bg-primary/5 flex items-center gap-3 text-sm">
                                <Trophy className="w-4 h-4 text-primary" />
                                <span className="text-foreground/70">Your standing:</span>
                                <span className="font-black text-primary">#{myRow.rank}</span>
                                <span className="text-foreground/50">with</span>
                                <span className="font-bold">{myRow.total_score}</span>
                                <span className="text-foreground/50">/ {myRow.total_possible} pts</span>
                            </div>
                        )}
                    </div>
                </div>

                {/* ── Teacher Replay Modal ──────────────────────────────────── */}
                {replayModal && (
                    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-start justify-center overflow-y-auto p-4">
                        <div className="bg-background border border-border rounded-2xl w-full max-w-2xl my-4 overflow-hidden shadow-2xl">
                            {/* Modal header */}
                            <div className="flex items-center gap-3 p-5 border-b border-border">
                                <div className="w-9 h-9 rounded-full bg-primary/20 text-primary text-sm font-bold flex items-center justify-center shrink-0">
                                    {replayModal.student.student_name[0]}
                                </div>
                                <div className="flex-1 min-w-0">
                                    <h2 className="font-black text-base">{replayModal.student.student_name}</h2>
                                    <p className="text-xs text-foreground/50">
                                        Rank #{replayModal.student.rank} · {replayModal.student.total_score}/{replayModal.student.total_possible} pts
                                    </p>
                                </div>
                                <button
                                    onClick={() => setReplayModal(null)}
                                    className="p-2 rounded-xl hover:bg-foreground/10 transition-colors text-foreground/50"
                                >
                                    <X className="w-5 h-5" />
                                </button>
                            </div>

                            {/* Modal body */}
                            {replayLoading ? (
                                <div className="flex items-center justify-center p-12">
                                    <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                                </div>
                            ) : replayModal.subs.length === 0 ? (
                                <div className="flex flex-col items-center justify-center p-12 text-foreground/30">
                                    <Terminal className="w-10 h-10 mb-2 opacity-30" />
                                    <p>No submissions for this contest</p>
                                </div>
                            ) : (
                                <div className="p-5 space-y-6 max-h-[70vh] overflow-y-auto">
                                    {contest.problems.map((cp: any) => {
                                        const problemSubs = replayModal.subs.filter(
                                            (s: any) => s.assignment_id === cp.assignment_id
                                        );
                                        return (
                                            <div key={cp.id}>
                                                <div className="flex items-center gap-2 mb-3">
                                                    <span className="w-7 h-7 rounded-lg bg-foreground/10 text-foreground/70 text-xs font-black flex items-center justify-center shrink-0">
                                                        {cp.label}
                                                    </span>
                                                    <span className="font-bold text-sm">{cp.title}</span>
                                                    {problemSubs.length === 0 && (
                                                        <span className="text-xs text-foreground/30 ml-auto">No submissions</span>
                                                    )}
                                                </div>
                                                <div className="space-y-3 pl-9">
                                                    {problemSubs.map((sub: any) => {
                                                        const log = typeof sub.replay_log === 'string'
                                                            ? (() => { try { return JSON.parse(sub.replay_log); } catch { return null; } })()
                                                            : sub.replay_log || null;
                                                        return <SubmissionReplayCard
                                                            key={sub.id} sub={sub} log={log}
                                                            onWatchReplay={(replayLog, lang) => {
                                                                setPlaybackData({ log: replayLog, language: lang });
                                                                setShowPlayback(true);
                                                            }}
                                                        />;
                                                    })}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* Code Playback Modal (overview view) */}
                {showPlayback && playbackData && (
                    <CodePlayback
                        replayLog={playbackData.log}
                        language={playbackData.language}
                        onClose={() => setShowPlayback(false)}
                    />
                )}
            </div>
        );
    }

    // ── Solve view ────────────────────────────────────────────────────────────
    return (
        <div className="h-screen bg-background text-foreground flex flex-col overflow-hidden relative">
            <CheatWarningOverlay show={showCheatWarning} count={tabSwitchCount} onDismiss={() => setShowCheatWarning(false)} />

            {/* Submit confirmation dialog */}
            {showSubmitConfirm && (
                <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center">
                    <div className="bg-background border border-border rounded-2xl p-8 max-w-sm w-full text-center shadow-2xl">
                        <div className="w-14 h-14 rounded-full bg-primary/15 border border-primary/30 flex items-center justify-center mx-auto mb-4">
                            <CloudUpload className="w-7 h-7 text-primary" />
                        </div>
                        <h2 className="text-lg font-black mb-2">Submit Solution?</h2>
                        <p className="text-sm text-foreground/60 mb-6">
                            This will be graded against all test cases.
                            {selectedProblem && <span className="block mt-1 text-foreground/40">Problem {selectedProblem.label}: {selectedProblem.title}</span>}
                        </p>
                        <div className="flex gap-3">
                            <button
                                onClick={() => setShowSubmitConfirm(false)}
                                className="flex-1 py-2.5 rounded-xl font-bold border border-border hover:bg-foreground/5 transition-colors"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={doSubmit}
                                className="flex-1 py-2.5 bg-primary text-white rounded-xl font-bold hover:bg-primary/90 transition-colors shadow-lg shadow-primary/20"
                            >
                                Submit
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Contest ended overlay */}
            {contest.status === 'ended' && user?.role !== 'teacher' && (
                <div className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm flex items-center justify-center">
                    <div className="bg-background border border-border rounded-2xl p-8 max-w-sm w-full text-center shadow-2xl">
                        <div className="w-14 h-14 rounded-full bg-foreground/10 border border-border flex items-center justify-center mx-auto mb-4">
                            <Lock className="w-7 h-7 text-foreground/50" />
                        </div>
                        <h2 className="text-lg font-black mb-2">Contest Ended</h2>
                        <p className="text-sm text-foreground/60 mb-6">
                            Time's up! No more submissions can be made.
                        </p>
                        <button
                            onClick={() => setView('overview')}
                            className="w-full py-2.5 bg-primary text-white rounded-xl font-bold hover:bg-primary/90 transition-colors"
                        >
                            View Results
                        </button>
                    </div>
                </div>
            )}

            {headerJsx}

            <div className="flex flex-1 overflow-hidden">
                {/* Left: problem description */}
                <div className="w-[42%] min-w-[320px] max-w-[600px] border-r border-border flex flex-col overflow-hidden">
                    <div className="flex-1 overflow-y-auto p-6">
                        {isLoadingProblem ? (
                            <div className="flex items-center justify-center h-40">
                                <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                            </div>
                        ) : assignment ? (
                            <div>
                                {/* Problem header */}
                                <div className="mb-5">
                                    <h1 className="text-xl font-black text-foreground mb-2">
                                        {selectedProblem?.label}. {assignment.title}
                                    </h1>
                                    <div className="flex flex-wrap items-center gap-3 text-xs text-foreground/50">
                                        <span className="flex items-center gap-1">
                                            <Trophy className="w-3 h-3 text-yellow-400" />
                                            {selectedProblem?.points} pts
                                        </span>
                                        {assignment.time_limit && (
                                            <span className="flex items-center gap-1">
                                                <Clock className="w-3 h-3" />
                                                {assignment.time_limit}s
                                            </span>
                                        )}
                                        {assignment.memory_limit && (
                                            <span>{assignment.memory_limit} MB</span>
                                        )}
                                        {selectedProblem?.is_solved && (
                                            <span className="flex items-center gap-1 text-green-400 font-bold">
                                                <CheckCircle2 className="w-3 h-3" />
                                                Solved
                                            </span>
                                        )}
                                    </div>
                                </div>

                                {/* Description */}
                                <MarkdownContent content={assignment.description || ''} />

                                {/* Sample test cases */}
                                {sampleCases.length > 0 && (
                                    <div className="mt-6 space-y-4">
                                        <div className="text-xs font-bold text-foreground/40 uppercase tracking-widest">
                                            Sample Test Cases
                                        </div>
                                        {sampleCases.map((tc: any, i: number) => (
                                            <div key={tc.id} className="rounded-xl border border-border overflow-hidden">
                                                <div className="px-3 py-1.5 bg-foreground/[0.03] border-b border-border text-xs font-bold text-foreground/40">
                                                    Sample {i + 1}
                                                </div>
                                                <div className="grid grid-cols-2 divide-x divide-border">
                                                    <div className="p-3">
                                                        <div className="text-[10px] font-bold text-foreground/30 uppercase mb-1.5">Input</div>
                                                        <pre className="text-xs font-mono text-foreground/70 whitespace-pre-wrap break-all">{tc.input || '(empty)'}</pre>
                                                    </div>
                                                    <div className="p-3">
                                                        <div className="text-[10px] font-bold text-foreground/30 uppercase mb-1.5">Expected Output</div>
                                                        <pre className="text-xs font-mono text-foreground/70 whitespace-pre-wrap break-all">{tc.expected_output || '(empty)'}</pre>
                                                    </div>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        ) : null}
                    </div>
                </div>

                {/* Right: editor + console (+ optional leaderboard slide-in) */}
                <div className="flex-1 flex flex-col overflow-hidden">
                    {/* Toolbar */}
                    <div className="flex items-center gap-2 px-4 py-2 border-b border-border bg-background/60 shrink-0">
                        <Code2 className="w-4 h-4 text-foreground/40" />
                        <select
                            value={language}
                            onChange={e => handleLanguageChange(e.target.value)}
                            className="text-xs bg-foreground/5 border border-border rounded-lg px-2.5 py-1.5 font-mono text-foreground outline-none cursor-pointer hover:border-primary/40 transition-colors"
                        >
                            {(assignment?.allowed_languages || ['python']).map((l: string) => (
                                <option key={l} value={l}>{l}</option>
                            ))}
                        </select>
                        <div className="flex-1" />
                        <button
                            onClick={handleRun}
                            disabled={isRunning || isSubmitting || isLoadingProblem || contest.status === 'ended'}
                            title="Ctrl+Enter"
                            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-foreground/10 hover:bg-foreground/15 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                            <Play className="w-3.5 h-3.5" />
                            {isRunning ? 'Running...' : 'Run'}
                            <kbd className="hidden sm:inline ml-1 text-[10px] text-foreground/30 font-mono">⌃↵</kbd>
                        </button>
                        <button
                            onClick={handleSubmit}
                            disabled={isRunning || isSubmitting || isLoadingProblem || contest.status === 'ended'}
                            title="Ctrl+Shift+Enter"
                            className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold rounded-lg bg-primary text-white hover:bg-primary/90 transition-colors disabled:opacity-40 disabled:cursor-not-allowed shadow-lg shadow-primary/20"
                        >
                            <CloudUpload className="w-3.5 h-3.5" />
                            {isSubmitting ? 'Submitting...' : 'Submit'}
                            <kbd className="hidden sm:inline ml-1 text-[10px] text-white/40 font-mono">⌃⇧↵</kbd>
                        </button>
                    </div>

                    {/* Editor */}
                    <div className="flex-1 overflow-hidden">
                        <Editor
                            height="100%"
                            language={language === 'cpp' ? 'cpp' : language === 'java' ? 'java' : 'python'}
                            defaultValue={LANG_STARTERS[language] ?? ''}
                            onChange={v => { codeRef.current = v ?? ''; }}
                            onMount={(editor, monaco) => {
                                editorRef.current = editor;
                                // Keyboard shortcuts: Ctrl+Enter = Run, Ctrl+Shift+Enter = Submit
                                editor.addAction({
                                    id: 'run-code',
                                    label: 'Run Code',
                                    keybindings: [monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter],
                                    run: () => handleRunRef.current(),
                                });
                                editor.addAction({
                                    id: 'submit-code',
                                    label: 'Submit Code',
                                    keybindings: [monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.Enter],
                                    run: () => handleSubmitRef.current(),
                                });
                                if (contest?.status === 'running' && user?.role !== 'teacher') {
                                    const noop = () => { };
                                    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyC, noop);
                                    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyX, noop);
                                    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyV, noop);
                                    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.KeyV, noop);
                                }
                                editor.onDidChangeModelContent(e => {
                                    if (replayLogRef.current.startedAt === 0) return;
                                    const t = Date.now() - replayLogRef.current.startedAt;
                                    for (const change of e.changes) {
                                        const ins = change.text.length;
                                        const del = change.rangeLength;
                                        if (replayLogRef.current.events.length < 10000) {
                                            replayLogRef.current.events.push({ t, ins, del });
                                        }
                                        // Flag as suspicious paste: large single insert (100+ chars) after 5s
                                        // Threshold raised to avoid false-positives from IDE completions
                                        if (ins > 100 && t > 5000 && replayLogRef.current.pastes.length < 50) {
                                            replayLogRef.current.pastes.push({ t, text: change.text.slice(0, 500) });
                                        }
                                    }
                                    // Periodic code snapshot (every 3s, only when code changed)
                                    const snaps = replayLogRef.current.snapshots;
                                    const lastSnapT = snaps.length > 0 ? snaps[snaps.length - 1].t : 0;
                                    const code = editor.getValue();
                                    if (t - lastSnapT >= 3000 && code !== replayLogRef.current.lastSnapshotCode) {
                                        const estSize = snaps.reduce((s, snap) => s + snap.c.length + 20, 0);
                                        if (estSize < 460000) {
                                            snaps.push({ t, c: code });
                                            replayLogRef.current.lastSnapshotCode = code;
                                        }
                                    }
                                });
                            }}
                            theme="vs-dark"
                            options={{
                                fontSize: 13,
                                minimap: { enabled: false },
                                scrollBeyondLastLine: false,
                                wordWrap: 'on',
                                padding: { top: 12, bottom: 12 },
                                lineNumbers: 'on',
                                renderLineHighlight: 'line',
                                contextmenu: false,
                            }}
                        />
                    </div>

                    {/* Console / results */}
                    {(testResults.length > 0 || submitVerdict || isRunning || isSubmitting) && (
                        <div className="h-52 border-t border-border bg-background/80 flex flex-col overflow-hidden shrink-0">
                            <div className="flex items-center gap-2 px-4 py-2 border-b border-border shrink-0">
                                <Terminal className="w-3.5 h-3.5 text-foreground/40" />
                                <span className="text-xs font-bold text-foreground/40 uppercase tracking-wide">
                                    {submitVerdict ? 'Submission Result' : 'Test Results'}
                                </span>
                                <button
                                    onClick={() => { setTestResults([]); setSubmitVerdict(null); }}
                                    className="ml-auto text-xs text-foreground/30 hover:text-foreground transition-colors"
                                >
                                    Clear
                                </button>
                            </div>
                            <div className="flex-1 overflow-y-auto p-3 space-y-2">
                                {(isRunning || isSubmitting) && (
                                    <div className="flex items-center gap-2 text-xs text-foreground/50 p-2">
                                        <div className="w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                                        {isRunning ? 'Running against sample cases...' : 'Submitting...'}
                                    </div>
                                )}
                                {submitVerdict && !isSubmitting && (
                                    <div className={`p-3 rounded-xl text-sm font-bold border
                                        ${submitVerdict.verdict === 'Accepted'
                                            ? 'bg-green-500/10 border-green-500/30 text-green-400'
                                            : 'bg-red-500/10 border-red-500/30 text-red-400'}`}>
                                        <div className="flex items-center gap-2">
                                            {submitVerdict.verdict === 'Accepted'
                                                ? <CheckCircle2 className="w-5 h-5" />
                                                : <XCircle className="w-5 h-5" />}
                                            {submitVerdict.verdict}
                                        </div>
                                        {submitVerdict.verdict === 'Accepted' && (
                                            <div className="text-xs mt-1 font-normal text-green-400/70">
                                                Score: {submitVerdict.score}/{submitVerdict.total_points}
                                                {submitVerdict.execution_time ? ` · ${submitVerdict.execution_time}ms` : ''}
                                            </div>
                                        )}
                                        {submitVerdict.details && (
                                            <pre className="text-xs mt-2 font-mono text-red-300/70 whitespace-pre-wrap">{submitVerdict.details}</pre>
                                        )}
                                    </div>
                                )}
                                {testResults.length > 0 && !isRunning && (
                                    <div className="space-y-1.5">
                                        {testResults.map((r: any, i: number) => (
                                            <div
                                                key={i}
                                                className={`flex items-center gap-3 text-xs p-2.5 rounded-lg border
                                                    ${r.verdict === 'Accepted'
                                                        ? 'bg-green-500/8 border-green-500/20 text-green-400'
                                                        : 'bg-red-500/8 border-red-500/20 text-red-400'}`}
                                            >
                                                {r.verdict === 'Accepted'
                                                    ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                                    : <XCircle className="w-3.5 h-3.5 shrink-0" />}
                                                <span className="font-bold">Sample {i + 1}</span>
                                                <span className="text-foreground/50">{r.verdict}</span>
                                                {r.actual_output !== undefined && r.verdict !== 'Accepted' && (
                                                    <span className="ml-auto text-foreground/30 font-mono truncate max-w-[120px]" title={r.actual_output}>
                                                        got: {r.actual_output || '(empty)'}
                                                    </span>
                                                )}
                                                {r.execution_time != null && (
                                                    <span className="ml-auto text-foreground/30">{r.execution_time}ms</span>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </div>

                {/* Leaderboard slide-in panel */}
                {showLeaderboard && (
                    <div className="w-72 border-l border-border flex flex-col overflow-hidden bg-background">
                        <div className="flex items-center gap-2 px-4 py-3 border-b border-border shrink-0">
                            <Trophy className="w-4 h-4 text-yellow-400" />
                            <span className="font-bold text-sm">Leaderboard</span>
                            <button
                                onClick={() => fetchLeaderboard()}
                                className="ml-auto p-1 rounded-lg hover:bg-foreground/10 text-foreground/40 hover:text-foreground transition-colors"
                            >
                                <RefreshCw className="w-3 h-3" />
                            </button>
                        </div>
                        <div className="flex-1 overflow-y-auto">
                            {leaderboard.length === 0 ? (
                                <div className="flex flex-col items-center justify-center py-12 text-foreground/30">
                                    <Trophy className="w-8 h-8 mb-2 opacity-20" />
                                    <p className="text-xs">No submissions yet</p>
                                </div>
                            ) : (
                                <div className="divide-y divide-border">
                                    {leaderboard.map((row: any) => {
                                        const isMe = row.student_id === user?.id;
                                        return (
                                            <div
                                                key={row.student_id}
                                                className={`flex items-center gap-2.5 px-4 py-2.5 ${isMe ? 'bg-primary/5' : ''}`}
                                            >
                                                <span className={`text-xs font-black w-6 shrink-0 ${row.rank === 1 ? 'text-yellow-400' : row.rank === 2 ? 'text-slate-300' : row.rank === 3 ? 'text-amber-600' : 'text-foreground/30'}`}>
                                                    {row.rank === 1 ? '🥇' : row.rank === 2 ? '🥈' : row.rank === 3 ? '🥉' : `#${row.rank}`}
                                                </span>
                                                <div className="w-5 h-5 rounded-full bg-primary/20 text-primary text-[9px] font-bold flex items-center justify-center shrink-0">
                                                    {row.student_name[0]}
                                                </div>
                                                <span className={`text-xs font-semibold truncate flex-1 ${isMe ? 'text-primary' : ''}`}>
                                                    {row.student_name}{isMe && ' (you)'}
                                                </span>
                                                <span className="text-xs font-black text-foreground shrink-0">
                                                    {row.total_score}
                                                    <span className="text-foreground/30 font-normal">/{row.total_possible}</span>
                                                </span>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>

            {/* Code Playback Modal */}
            {showPlayback && playbackData && (
                <CodePlayback
                    replayLog={playbackData.log}
                    language={playbackData.language}
                    onClose={() => setShowPlayback(false)}
                />
            )}
        </div>
    );
};

export default ContestPage;
