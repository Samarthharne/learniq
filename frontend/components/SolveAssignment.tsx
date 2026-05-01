import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import {
    Play,
    CloudUpload,
    ChevronLeft,
    Cpu,
    Settings,
    Code2,
    FileText,
    History,
    CheckCircle2,
    XCircle,
    ChevronDown,
    BrainCircuit,
    Clock,
    Terminal,
    X,
    Rocket,
    Trophy,
    PartyPopper,
    Sparkles,
    RefreshCw,
    ChevronUp,
    Zap,
    BookOpen,
    Tag,
    Timer,
    Film,
    AlertTriangle,
    EyeOff
} from 'lucide-react';
import { API_ENDPOINTS, apiRequest, API_BASE_URL } from '../src/api';
import toast from 'react-hot-toast';
import Editor from '@monaco-editor/react';
import { socketService } from '../src/socket';
import CodePlayback from './CodePlayback';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import rehypeSanitize from 'rehype-sanitize';

// ─── Markdown Renderer ────────────────────────────────────────────────────────
const MarkdownContent: React.FC<{ content: string }> = ({ content }) => (
    <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeHighlight, rehypeSanitize]}
        components={{
            h1: ({ children }) => <h1 className="text-xl font-bold text-foreground mt-6 mb-3">{children}</h1>,
            h2: ({ children }) => <h2 className="text-lg font-bold text-foreground mt-5 mb-2">{children}</h2>,
            h3: ({ children }) => <h3 className="text-base font-semibold text-foreground mt-4 mb-2">{children}</h3>,
            p: ({ children }) => <p className="text-foreground/70 leading-7 mb-4">{children}</p>,
            a: ({ href, children }) => <a href={href} target="_blank" rel="noreferrer" className="text-primary hover:underline">{children}</a>,
            ul: ({ children }) => <ul className="list-disc list-inside text-foreground/70 mb-4 space-y-1">{children}</ul>,
            ol: ({ children }) => <ol className="list-decimal list-inside text-foreground/70 mb-4 space-y-1">{children}</ol>,
            li: ({ children }) => <li className="ml-2">{children}</li>,
            blockquote: ({ children }) => (
                <blockquote className="border-l-4 border-primary/50 pl-4 my-4 text-foreground/40 italic">{children}</blockquote>
            ),
            code: ({ className, children, ...props }: any) => {
                const isInline = !className;
                if (isInline) {
                    return (
                        <code className="bg-foreground/10 text-foreground font-mono text-[0.85em] px-1.5 py-0.5 rounded" {...props}>
                            {children}
                        </code>
                    );
                }
                return (
                    <code className={`${className ?? ''} block`} {...props}>
                        {children}
                    </code>
                );
            },
            pre: ({ children }) => (
                <pre className="bg-foreground/[0.03] border-2 border-border rounded-lg p-4 my-4 overflow-x-auto font-mono text-sm text-foreground">
                    {children}
                </pre>
            ),
            table: ({ children }) => (
                <div className="overflow-x-auto my-4">
                    <table className="border-collapse w-full text-sm">{children}</table>
                </div>
            ),
            th: ({ children }) => <th className="bg-foreground/[0.05] border border-border px-4 py-2 text-left text-foreground font-semibold">{children}</th>,
            td: ({ children }) => <td className="border border-border px-4 py-2 text-foreground/70">{children}</td>,
            strong: ({ children }) => <strong className="font-semibold text-foreground">{children}</strong>,
            em: ({ children }) => <em className="italic text-foreground/80">{children}</em>,
            hr: () => <hr className="border-border my-6" />,
        }}
    >
        {content}
    </ReactMarkdown>
);

const ordinal = (n: number) => {
    const s = ['th', 'st', 'nd', 'rd'];
    const v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

const fmtTime = (secs: number) => {
    const h = Math.floor(secs / 3600), m = Math.floor((secs % 3600) / 60), s = secs % 60;
    const pad = (n: number) => String(n).padStart(2, '0');
    return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
};

const formatResults = (results: any[], hideNonSample = false) =>
    results.map((res: any, i: number) => ({
        id: i,
        status: res.verdict === 'Accepted' ? 'Passed' : res.verdict,
        verdict: res.verdict,
        input: hideNonSample && !res.is_sample ? 'Hidden' : res.input,
        expected: hideNonSample && !res.is_sample ? 'Hidden' : res.expected_output,
        actual: hideNonSample && !res.is_sample ? (res.verdict === 'Accepted' ? 'Accepted' : 'Incorrect') : res.actual_output,
        runtime: res.execution_time ? (res.execution_time * 1000).toFixed(0) + 'ms' : 'N/A',
        error: res.error_message,
    }));

// ─── Anti-cheat thresholds ────────────────────────────────────────────────────
const TAB_SWITCH_WARN = 3;
const TAB_SWITCH_BAN  = 5;

// ─── Cheat Warning Overlay ───────────────────────────────────────────────────
const CheatWarningOverlay: React.FC<{ show: boolean; count: number; onDismiss: () => void }> = ({ show, count, onDismiss }) => {
    if (!show) return null;
    const banned = count >= TAB_SWITCH_BAN;
    return (
        <div className="fixed inset-0 z-[200] bg-black/85 backdrop-blur-md flex items-center justify-center">
            <div className="bg-background border border-red-500/40 rounded-2xl p-10 max-w-sm w-full text-center shadow-2xl">
                <div className="w-16 h-16 rounded-full bg-red-500/15 border border-red-500/30 flex items-center justify-center mx-auto mb-5">
                    <EyeOff className="w-8 h-8 text-red-400" />
                </div>
                <h2 className="text-xl font-black text-red-400 mb-2">Tab Switch Detected</h2>
                <p className="text-sm text-foreground/60 mb-1">
                    You navigated away from the assignment.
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
                    Return to Assignment
                </button>
            </div>
        </div>
    );
};

// ─── Main Component ────────────────────────────────────────────────────────────
const SolveAssignment: React.FC = () => {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const contestId = searchParams.get('contest_id') ? parseInt(searchParams.get('contest_id')!) : null;
    const [contestTitle, setContestTitle] = useState<string | null>(null);
    const [assignment, setAssignment] = useState<any>(null);
    const [isLoading, setIsLoading] = useState(true);
    const editorRef = useRef<any>(null);
    const codeRef = useRef<string>('');
    const [activeTab, setActiveTab] = useState<'description' | 'submissions'>('description');
    const [consoleOpen, setConsoleOpen] = useState(true);
    const [isRunning, setIsRunning] = useState(false);
    const [selectedLanguage, setSelectedLanguage] = useState<string>('python');
    const [availableLanguages, setAvailableLanguages] = useState<string[]>(['python']);
    const [isLangDropdownOpen, setIsLangDropdownOpen] = useState(false);
    const [testResults, setTestResults] = useState<any[]>([]);
    const [consoleTab, setConsoleTab] = useState<'testcase' | 'result'>('testcase');
    const [selectedTestCaseIdx, setSelectedTestCaseIdx] = useState(0);
    const [user, setUser] = useState<any>(null);
    const [submissions, setSubmissions] = useState<any[]>([]);
    const [showSuccessModal, setShowSuccessModal] = useState(false);
    const [selectedSubmission, setSelectedSubmission] = useState<any>(null);
    const [showCodeModal, setShowCodeModal] = useState(false);
    const [isTimeUp, setIsTimeUp] = useState(false);
    const [showLeaveModal, setShowLeaveModal] = useState(false);
    // null = waiting for server response; number = authoritative elapsed seconds from server
    const [initialElapsedSeconds, setInitialElapsedSeconds] = useState<number | null>(null);

    // ── Replay log: records code snapshots for HackerRank-style playback ──────
    const replayLogRef = useRef<{
        snapshots: Array<{ t: number; c: string }>;
        events: Array<{ t: number; ins: number; del: number }>;
        pastes: Array<{ t: number; text: string }>;
        startedAt: number;
        lastSnapshotCode: string;
    }>({ snapshots: [], events: [], pastes: [], startedAt: 0, lastSnapshotCode: '' });
    const snapshotTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const [showPlayback, setShowPlayback] = useState(false);
    const [playbackData, setPlaybackData] = useState<any>(null);

    // ── Anti-cheat state ──────────────────────────────────────────────────────
    const [tabSwitchCount, setTabSwitchCount] = useState(0);
    const tabSwitchCountRef = useRef(0);
    const [showCheatWarning, setShowCheatWarning] = useState(false);
    const cheatFiredRef = useRef(false);

    useEffect(() => {
        const userData = localStorage.getItem('user');
        if (userData) setUser(JSON.parse(userData));
        fetchAssignment();
        fetchSubmissions();
        if (contestId) {
            apiRequest(API_ENDPOINTS.CONTESTS.GET(contestId))
                .then((d: any) => setContestTitle(d.contest?.title || null))
                .catch(() => {});
            socketService.joinContest(contestId);
        }
    }, [id]);

    // Server-backed elapsed timer: resume the clock on mount, pause it on unmount / tab-close.
    // Works for ALL assignments (with or without duration_minutes) so every student
    // gets accurate "time spent" tracking that survives page reloads and device switches.
    useEffect(() => {
        if (!assignment?.id || !id) return;

        const assignmentNumId = parseInt(id);
        const pauseUrl = `${API_BASE_URL}/api/assignments/${assignmentNumId}/session/pause`;

        // Resume (or create) the server-side timer, get back elapsed_seconds.
        apiRequest(`${API_ENDPOINTS.ASSIGNMENTS.CREATE}/${assignmentNumId}/session`, { method: 'POST' })
            .then((data: any) => {
                const elapsed: number = data.elapsed_seconds ?? 0;
                if (data.is_expired) {
                    setIsTimeUp(true);
                    localStorage.setItem(`assignment_expired_${assignmentNumId}`, 'true');
                    // Still seed the timer display so it shows the limit
                    setInitialElapsedSeconds(elapsed);
                } else {
                    setInitialElapsedSeconds(elapsed);
                    // Keep elapsed in sync and clear any stale expired flag (e.g. assignment was
                    // deleted and recreated with the same ID — server is the source of truth).
                    localStorage.setItem(`assignment_elapsed_${assignmentNumId}`, String(elapsed));
                    localStorage.removeItem(`assignment_expired_${assignmentNumId}`);
                }
            })
            .catch(() => {
                // Server unreachable — fall back to localStorage so the UI still works
                const stored = parseInt(
                    localStorage.getItem(`assignment_elapsed_${assignmentNumId}`) || '0', 10
                );
                setInitialElapsedSeconds(stored);
            });

        // ── Pause on hard tab-close / browser crash ──────────────────────────
        // fetch with keepalive: true is the only reliable way to fire a
        // credentialled POST during the unload event. sendBeacon can't set headers.
        const token = localStorage.getItem('token');
        const pauseOnUnload = () => {
            if (!token) return;
            fetch(pauseUrl, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json',
                },
                keepalive: true,
            }).catch(() => { });
        };
        window.addEventListener('beforeunload', pauseOnUnload);

        return () => {
            window.removeEventListener('beforeunload', pauseOnUnload);
            // Normal SPA navigation (back button, route change) — fire and forget.
            apiRequest(
                `${API_ENDPOINTS.ASSIGNMENTS.CREATE}/${assignmentNumId}/session/pause`,
                { method: 'POST' }
            ).catch(() => { });
        };
    }, [assignment?.id]);

    useEffect(() => {
        if (!id || !assignment || !user) return;
        const socket = socketService.getSocket();
        if (!socket) return;
        socketService.joinClassroom(assignment.classroom_id, user.role);

        const handleAssignmentUpdated = (data: { assignment_id: number }) => {
            if (data.assignment_id === parseInt(id)) {
                toast.success('Assignment updated by teacher. Refreshing...', { icon: '🔄' });
                fetchAssignment();
            }
        };
        const handleAssignmentDeleted = (data: { assignment_id: number }) => {
            if (data.assignment_id === parseInt(id)) {
                toast.error('This assignment has been deleted by the teacher.');
                navigate('/dashboard');
            }
        };
        socket.on('assignment_updated', handleAssignmentUpdated);
        socket.on('assignment_deleted', handleAssignmentDeleted);
        return () => {
            socket.off('assignment_updated', handleAssignmentUpdated);
            socket.off('assignment_deleted', handleAssignmentDeleted);
            // Do NOT remove the classroom room — the user is still enrolled and
            // Dashboard / other pages still need those events delivered.
        };
    }, [id, assignment?.classroom_id, assignment?.id]);

    // Intercept the browser back button so it shows the leave modal instead of navigating away
    useEffect(() => {
        if (!assignment) return;
        // Push a dummy history entry so the native back button triggers popstate
        window.history.pushState(null, '', window.location.href);
        const handlePopState = () => {
            // Re-push to "lock" the URL, then surface the custom modal
            window.history.pushState(null, '', window.location.href);
            setShowLeaveModal(true);
        };
        window.addEventListener('popstate', handlePopState);
        return () => window.removeEventListener('popstate', handlePopState);
    }, [assignment?.id]);

    // Show the browser's native "leave page?" dialog on tab close / hard refresh
    useEffect(() => {
        if (!assignment) return;
        const handleBeforeUnload = (e: BeforeUnloadEvent) => {
            e.preventDefault();
            // Chrome requires returnValue to trigger the dialog
            e.returnValue = '';
        };
        window.addEventListener('beforeunload', handleBeforeUnload);
        return () => window.removeEventListener('beforeunload', handleBeforeUnload);
    }, [assignment?.id]);

    // ── Anti-cheat: tab-switch detection + clipboard blocking ─────────────────
    useEffect(() => {
        if (!assignment || user?.role === 'teacher') return;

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
            toast('Clipboard actions are disabled during assignments.', { icon: '🚫', id: 'no-clipboard' });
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
    }, [assignment, user?.role]);

    const getInitials = () => {
        if (!user || !user.full_name) return 'JD';
        return user.full_name.split(' ').map((n: string) => n[0]).join('').toUpperCase().substring(0, 2);
    };

    const fetchAssignment = async () => {
        try {
            const response = await apiRequest(`${API_ENDPOINTS.ASSIGNMENTS.CREATE}/${id}`, { method: 'GET' });
            setAssignment(response.assignment);
            // If the teacher granted extra attempts, clear any stale time-expired lock
            if ((response.assignment.extra_attempts ?? 0) > 0) {
                localStorage.removeItem(`assignment_expired_${id}`);
                setIsTimeUp(false);
            }
            let langs = ['python'];
            try {
                const parsed = JSON.parse(response.assignment.language || '["python"]');
                langs = Array.isArray(parsed) ? parsed : [parsed];
            } catch {
                langs = [response.assignment.language || 'python'];
            }
            setAvailableLanguages(langs);
            const initial = langs[0];
            setSelectedLanguage(initial);
            let template = '';
            if (response.assignment.template_code) {
                try {
                    const templates = typeof response.assignment.template_code === 'string'
                        ? JSON.parse(response.assignment.template_code)
                        : response.assignment.template_code;
                    template = templates[initial];
                } catch { /* ignore */ }
            }
            codeRef.current = template || `# Write your ${initial} code here\n`;
            editorRef.current?.setValue(codeRef.current);
            // Initialize replay recording
            replayLogRef.current = {
                snapshots: [{ t: 0, c: codeRef.current }],
                events: [], pastes: [],
                startedAt: Date.now(),
                lastSnapshotCode: codeRef.current,
            };
        } catch {
            toast.error('Failed to load assignment');
        } finally {
            setIsLoading(false);
        }
    };

    const fetchSubmissions = async () => {
        try {
            const response = await apiRequest(API_ENDPOINTS.SUBMISSIONS.GET_BY_ASSIGNMENT(parseInt(id!)));
            setSubmissions(response.submissions);
        } catch {
            console.error('Failed to load submissions');
        }
    };

    const handleViewCode = async (submissionId: number) => {
        try {
            const response = await apiRequest(`${API_BASE_URL}/api/submissions/${submissionId}`);
            setSelectedSubmission(response.submission);
            setShowCodeModal(true);
        } catch {
            toast.error('Failed to load submission code');
        }
    };

    const handleRun = async () => {
        if (!assignment) return;
        setIsRunning(true);
        setConsoleOpen(true);
        setConsoleTab('result');
        try {
            const response = await apiRequest(API_ENDPOINTS.SUBMISSIONS.RUN, {
                method: 'POST',
                body: { assignment_id: parseInt(id!), code: codeRef.current, language: selectedLanguage }
            });
            if (response.results) {
                setTestResults(formatResults(response.results));
                setSelectedTestCaseIdx(0);
                if (response.summary.passed === response.summary.total_test_cases) {
                    toast.success('All test cases passed!', { position: 'bottom-right' });
                } else {
                    toast.error(`${response.summary.failed} test(s) failed`, { position: 'bottom-right' });
                }
            }
        } catch (error: any) {
            const detailMsg = error.details?.oj_raw?.error ? `: ${error.details.oj_raw.error}` : '';
            toast.error(`${error.message || 'Failed to run code'}${detailMsg}`, { duration: 5000 });
        } finally {
            setIsRunning(false);
        }
    };

    const handleSubmit = async () => {
        if (!assignment) return;
        if (tabSwitchCountRef.current >= TAB_SWITCH_BAN) {
            toast.error(`Submissions blocked: too many tab switches (${tabSwitchCountRef.current})`, { duration: 5000 });
            return;
        }
        const attemptsUsed = submissions.length;
        const maxAttempts = assignment.max_attempts;
        const extraAttempts = assignment.extra_attempts ?? 0;
        if (maxAttempts && attemptsUsed >= maxAttempts + extraAttempts && !assignment.is_completed) {
            toast.error('No attempts remaining');
            return;
        }
        setIsRunning(true);
        setConsoleOpen(true);
        setConsoleTab('result');
        try {
            // Build replay log with code snapshots for playback
            const log = replayLogRef.current;
            // Take a final snapshot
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
                language: selectedLanguage,
                duration_ms: log.startedAt > 0 ? Date.now() - log.startedAt : 0,
            });
            const submitBody: any = {
                assignment_id: parseInt(id!), code: codeRef.current,
                language: selectedLanguage, replay_log: replayLog,
            };
            if (contestId) submitBody.contest_id = contestId;
            const response = await apiRequest(API_ENDPOINTS.SUBMISSIONS.SUBMIT, {
                method: 'POST',
                body: submitBody
            });
            if (response.submission) {
                setTestResults(formatResults(response.submission.results || [], true));
                setSelectedTestCaseIdx(0);
                if (response.submission.verdict === 'Accepted') {
                    toast.success('🎉 Accepted!', { position: 'bottom-right' });
                    setShowSuccessModal(true);
                    setAssignment((prev: any) => ({ ...prev, is_completed: true }));
                } else {
                    toast.error(`Result: ${response.submission.verdict}`, { position: 'bottom-right' });
                }
                fetchSubmissions();
            }
        } catch (error: any) {
            toast.error(error.message || 'Failed to submit code');
        } finally {
            setIsRunning(false);
        }
    };

    if (isLoading) {
        return (
            <div className="min-h-screen bg-background flex items-center justify-center">
                <div className="flex flex-col items-center gap-4">
                    <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
                    <p className="text-muted-foreground text-sm font-medium">Loading problem...</p>
                </div>
            </div>
        );
    }

    if (!assignment) return null;

    const totalPoints = (assignment.test_cases || []).reduce((acc: number, tc: any) => acc + (tc.points || 0), 0);
    const sampleCases = (assignment.test_cases || []).filter((tc: any) => tc.is_sample);

    return (
        <div className="h-[100dvh] flex flex-col bg-background text-foreground overflow-hidden" style={{ fontFamily: 'var(--font-heading)' }}>

            <CheatWarningOverlay show={showCheatWarning} count={tabSwitchCount} onDismiss={() => setShowCheatWarning(false)} />

            {/* Leave Confirmation Modal */}
            {showLeaveModal && (
                <div className="fixed inset-0 z-[110] bg-background/80 backdrop-blur-sm flex items-center justify-center">
                    <div className="bg-card border border-border rounded-2xl p-7 max-w-sm w-full mx-4 shadow-2xl">
                        <div className="flex items-center gap-3 mb-4">
                            <div className="w-10 h-10 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                                <Timer className="w-5 h-5 text-primary" />
                            </div>
                            <h2 className="text-base font-bold text-foreground">Leave without submitting?</h2>
                        </div>
                        <div className="space-y-3 mb-6">
                            <div className="flex items-start gap-2.5">
                                <span className="mt-0.5 w-4 h-4 rounded-full bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
                                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                                </span>
                                <p className="text-foreground/60 text-sm leading-5">
                                    Your <span className="text-amber-500 font-medium">timer will be paused</span> — it won't reset, but it stops counting until you come back.
                                </p>
                            </div>
                            <div className="flex items-start gap-2.5">
                                <span className="mt-0.5 w-4 h-4 rounded-full bg-red-500/15 border border-red-500/30 flex items-center justify-center shrink-0">
                                    <span className="w-1.5 h-1.5 rounded-full bg-red-500"></span>
                                </span>
                                <p className="text-foreground/60 text-sm leading-5">
                                    {assignment?.is_completed
                                        ? <>Your code is <span className="text-foreground font-medium">not saved</span> — the editor will reset to the last submitted version.</>
                                        : <>You haven't submitted yet — <span className="text-red-500 font-medium">your current code will be lost</span> if you leave.</>}
                                </p>
                            </div>
                            {assignment?.duration_minutes && (
                                <div className="flex items-start gap-2.5">
                                    <span className="mt-0.5 w-4 h-4 rounded-full bg-foreground/15 border border-border flex items-center justify-center shrink-0">
                                        <span className="w-1.5 h-1.5 rounded-full bg-foreground/40"></span>
                                    </span>
                                    <p className="text-foreground/60 text-sm leading-5">
                                        This assignment has a <span className="text-foreground font-medium">time limit</span> — elapsed time counts against your deadline.
                                    </p>
                                </div>
                            )}
                        </div>
                        <div className="flex gap-3">
                            <button
                                onClick={() => setShowLeaveModal(false)}
                                className="flex-1 px-4 py-2 bg-foreground/5 hover:bg-foreground/10 border border-border text-foreground text-sm font-medium rounded-lg transition-colors"
                            >
                                Keep Working
                            </button>
                            <button
                                onClick={() => navigate(contestId ? `/contest/${contestId}` : '/dashboard')}
                                className="flex-1 px-4 py-2 bg-amber-500 hover:brightness-110 text-white text-sm font-semibold rounded-lg transition-colors"
                            >
                                Leave Anyway
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Time Expired Overlay */}
            {isTimeUp && (
                <div className="fixed inset-0 z-[100] bg-background/80 backdrop-blur-sm flex items-center justify-center">
                    <div className="bg-card border border-red-500/40 rounded-2xl p-8 max-w-sm w-full mx-4 text-center shadow-2xl shadow-red-500/10">
                        <div className="w-16 h-16 rounded-full bg-red-500/10 border border-red-500/20 flex items-center justify-center mx-auto mb-4">
                            <Clock className="w-8 h-8 text-red-500" />
                        </div>
                        <h2 className="text-xl font-bold text-red-500 mb-2">Time's Up!</h2>
                        <p className="text-foreground/60 text-sm mb-6">The time limit for this assignment has expired. No further submissions are allowed.</p>
                        <button
                            onClick={() => navigate('/dashboard')}
                            className="w-full px-4 py-2.5 bg-red-500 hover:brightness-110 text-white text-sm font-semibold rounded-lg transition-colors"
                        >
                            Return to Dashboard
                        </button>
                    </div>
                </div>
            )}

            {/* Top Navigation */}
            <nav className="h-[50px] bg-background border-b-2 border-border flex items-center justify-between px-4 shrink-0 z-50">
                {/* Left */}
                <div className="flex items-center gap-3 min-w-0">
                    <button
                        onClick={() => setShowLeaveModal(true)}
                        className="flex items-center gap-1.5 text-foreground/40 hover:text-foreground transition-colors text-sm"
                    >
                        <ChevronLeft className="w-4 h-4" />
                        <span className="hidden sm:inline">Back</span>
                    </button>
                    {contestId && contestTitle && (
                        <>
                            <div className="h-4 w-px bg-border" />
                            <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-yellow-400 bg-yellow-500/10 border border-yellow-500/20 px-2 py-0.5 rounded-full">
                                <Trophy className="w-2.5 h-2.5" /> {contestTitle}
                            </span>
                        </>
                    )}
                    <div className="h-4 w-px bg-border" />
                    <div className="flex items-center gap-2 min-w-0">
                        <BrainCircuit className="w-4 h-4 text-primary shrink-0" />
                        <span className="text-sm font-semibold truncate max-w-[180px] text-foreground">{assignment.title}</span>
                    </div>
                    {assignment.is_completed ? (
                        <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-emerald-500 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-full">
                            <CheckCircle2 className="w-2.5 h-2.5" /> Solved
                        </span>
                    ) : (
                        <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-primary bg-primary/10 border border-primary/20 px-2 py-0.5 rounded-full">
                            <Clock className="w-2.5 h-2.5" /> Pending
                        </span>
                    )}
                </div>

                {/* Center */}
                <div className="flex items-center gap-4">
                    <ElapsedTimer
                        assignmentId={assignment.id}
                        initialSeconds={initialElapsedSeconds}
                        durationMinutes={assignment.duration_minutes ?? undefined}
                        onExpire={assignment.duration_minutes ? () => {
                            setIsTimeUp(true);
                            localStorage.setItem(`assignment_expired_${assignment.id}`, 'true');
                            toast.error("Time's up! Submissions are now disabled.");
                            // Persist expiry to server so teacher stats reflect it immediately
                            apiRequest(`${API_ENDPOINTS.ASSIGNMENTS.CREATE}/${assignment.id}/session/pause`, { method: 'POST' }).catch(() => {});
                        } : undefined}
                    />
                    {assignment.max_attempts ? (
                        <div className={`flex items-center gap-1.5 text-xs font-medium ${assignment.max_attempts + (assignment.extra_attempts ?? 0) - submissions.length <= 1 ? 'text-red-500' : 'text-foreground/40'}`}>
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>{ordinal(submissions.length + 1)} try</span>
                        </div>
                    ) : (
                        <div className="flex items-center gap-1.5 text-foreground/40 text-xs">
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Unlimited</span>
                        </div>
                    )}
                </div>

                {/* Right */}
                <div className="flex items-center gap-2">
                    {/* Tab-switch counter badge */}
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
                    <button
                        onClick={handleRun}
                        disabled={isRunning || isTimeUp}
                        className="flex items-center gap-1.5 px-3.5 py-1.5 bg-foreground/5 hover:bg-foreground/10 border-2 border-border hover:border-foreground/20 text-foreground text-xs font-medium rounded-md transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                        {isRunning ? (
                            <Zap className="w-3.5 h-3.5 text-primary animate-pulse" />
                        ) : (
                            <Play className="w-3 h-3 fill-current" />
                        )}
                        Run
                    </button>
                    <button
                        onClick={handleSubmit}
                        disabled={isRunning || isTimeUp}
                        className="flex items-center gap-1.5 px-3.5 py-1.5 bg-primary hover:brightness-110 text-white text-xs font-semibold rounded-md transition-all shadow-lg shadow-primary/15 disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                        <CloudUpload className="w-3.5 h-3.5" />
                        {assignment.is_completed ? 'Re-submit' : (
                            assignment.max_attempts ? `Submit (${submissions.length}/${assignment.max_attempts + (assignment.extra_attempts ?? 0)})` : 'Submit'
                        )}
                    </button>
                    <div className="ml-1 w-7 h-7 rounded-full bg-primary/20 border border-primary/30 flex items-center justify-center text-[10px] font-bold text-primary">
                        {getInitials()}
                    </div>
                </div>
            </nav>

            {/* Main Content */}
            <div className="flex-1 flex overflow-hidden">

                {/* Left Panel */}
                <div className="w-[43%] min-w-[300px] flex flex-col bg-background border-r-2 border-border overflow-hidden">

                    {/* Tab Bar */}
                    <div className="flex items-center border-b-2 border-border px-1 bg-background shrink-0">
                        {[
                            { id: 'description', label: 'Description', icon: <FileText className="w-3.5 h-3.5" /> },
                            { id: 'submissions', label: 'Submissions', icon: <History className="w-3.5 h-3.5" /> },
                        ].map(tab => (
                            <button
                                key={tab.id}
                                onClick={() => setActiveTab(tab.id as any)}
                                className={`flex items-center gap-2 px-4 py-3 text-xs font-medium border-b-2 transition-all ${activeTab === tab.id
                                    ? 'border-primary text-primary'
                                    : 'border-transparent text-foreground/40 hover:text-foreground'
                                    }`}
                            >
                                {tab.icon}
                                {tab.label}
                                {tab.id === 'submissions' && submissions.length > 0 && (
                                    <span className="text-[9px] bg-foreground/10 border border-border text-foreground/40 px-1.5 py-0.5 rounded-full font-bold">
                                        {submissions.length}
                                    </span>
                                )}
                            </button>
                        ))}
                    </div>

                    {/* Content */}
                    <div className="flex-1 overflow-y-auto custom-scrollbar">
                        {activeTab === 'description' ? (
                            <div className="px-6 py-5">
                                {/* Solved Banner */}
                                {assignment.is_completed && (
                                    <div className="mb-5 flex items-center gap-3 bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-3.5">
                                        <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
                                        <div>
                                            <p className="text-xs font-semibold text-emerald-500">Challenge Solved</p>
                                            <p className="text-[10px] text-emerald-500/70 mt-0.5">You've successfully solved this problem</p>
                                        </div>
                                    </div>
                                )}

                                {/* Title + Meta */}
                                <h1 className="text-xl font-bold text-foreground mb-3 leading-tight">{assignment.title}</h1>
                                <div className="flex flex-wrap items-center gap-2 mb-6">
                                    <span className="flex items-center gap-1 text-[11px] font-semibold text-primary bg-primary/10 border border-primary/20 px-2.5 py-1 rounded-full">
                                        <Tag className="w-2.5 h-2.5" />
                                        {totalPoints} pts
                                    </span>
                                    <span className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground bg-foreground/[0.03] border border-border px-2.5 py-1 rounded-full">
                                        💾 {assignment.memory_limit}MB
                                    </span>
                                </div>

                                {/* Markdown Description */}
                                <div className="mb-6">
                                    <MarkdownContent content={assignment.description || ''} />
                                </div>

                                {/* Examples */}
                                {sampleCases.length > 0 && (
                                    <div className="space-y-5 mb-6">
                                        {sampleCases.map((tc: any, i: number) => (
                                            <div key={i}>
                                                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2.5">
                                                    Example {i + 1}
                                                </p>
                                                <div className="bg-foreground/[0.02] border border-border rounded-xl overflow-hidden">
                                                    <div className="p-4 space-y-2.5 font-mono text-sm">
                                                        <div className="flex gap-3">
                                                            <span className="text-muted-foreground font-semibold w-20 shrink-0 text-xs pt-0.5">Input</span>
                                                            <pre className="text-foreground whitespace-pre-wrap text-xs leading-relaxed">{tc.input}</pre>
                                                        </div>
                                                        <div className="flex gap-3 pt-2 border-t border-border/50">
                                                            <span className="text-muted-foreground font-semibold w-20 shrink-0 text-xs pt-0.5">Output</span>
                                                            <pre className="text-foreground whitespace-pre-wrap text-xs leading-relaxed">{tc.expected_output}</pre>
                                                        </div>
                                                        {tc.explanation && (
                                                            <div className="flex gap-3 pt-2 border-t border-border/50">
                                                                <span className="text-muted-foreground font-semibold w-20 shrink-0 text-xs pt-0.5">Explain</span>
                                                                <span className="text-muted-foreground text-xs leading-relaxed">{tc.explanation}</span>
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}

                                {/* Constraints */}
                                <div className="border-t border-border pt-5">
                                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3 flex items-center gap-2">
                                        <Settings className="w-3 h-3" />
                                        Constraints
                                    </p>
                                    <ul className="space-y-2">
                                        <li className="flex items-center gap-2 text-sm text-foreground/70">
                                            <span className="w-1.5 h-1.5 rounded-full bg-border shrink-0" />
                                            Memory limit: <code className="text-foreground bg-foreground/10 px-1.5 py-0.5 rounded text-xs font-mono ml-1">{assignment.memory_limit} MB</code>
                                        </li>
                                    </ul>
                                </div>
                            </div>
                        ) : (
                            <div className="p-4">
                                {submissions.length > 0 ? (
                                    <div className="space-y-2">
                                        {submissions.map((sub) => (
                                            <button
                                                key={sub.id}
                                                onClick={() => handleViewCode(sub.id)}
                                                className="w-full text-left bg-foreground/[0.02] hover:bg-foreground/[0.04] border border-border rounded-xl p-4 transition-all"
                                            >
                                                <div className="flex items-center justify-between">
                                                    <div className="flex items-center gap-3">
                                                        <div className={`w-2 h-2 rounded-full shrink-0 ${sub.verdict === 'Accepted' ? 'bg-emerald-500' : 'bg-red-500'}`} />
                                                        <div>
                                                            <p className={`text-sm font-semibold ${sub.verdict === 'Accepted' ? 'text-emerald-500' : 'text-red-500'}`}>
                                                                {sub.verdict}
                                                            </p>
                                                            <p className="text-[10px] text-muted-foreground mt-0.5">
                                                                {new Date(sub.submitted_at).toLocaleString()}
                                                            </p>
                                                        </div>
                                                    </div>
                                                    <div className="text-right">
                                                        <p className="text-xs font-mono text-foreground/70">{sub.score} / {sub.total_points} pts</p>
                                                        <p className="text-[10px] text-muted-foreground mt-0.5">{sub.language} · {sub.execution_time ? (sub.execution_time * 1000).toFixed(0) : 0}ms</p>
                                                    </div>
                                                </div>
                                            </button>
                                        ))}
                                    </div>
                                ) : (
                                    <div className="flex flex-col items-center justify-center py-20 text-muted-foreground/50">
                                        <History className="w-12 h-12 mb-3 opacity-20" />
                                        <p className="text-sm font-medium text-muted-foreground">No submissions yet</p>
                                        <p className="text-xs text-muted-foreground/70 mt-1">Submit your solution to see it here</p>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>

                {/* Right Panel: Editor + Console */}
                <div className="flex-1 flex flex-col min-w-0 overflow-hidden bg-background">

                    {/* Editor Toolbar */}
                    <div className="h-[42px] bg-card border-b-2 border-border flex items-center justify-between px-3 shrink-0">
                        <div className="relative">
                            <button
                                onClick={() => setIsLangDropdownOpen(!isLangDropdownOpen)}
                                className="flex items-center gap-2 px-3 py-1.5 bg-foreground/5 hover:bg-foreground/10 border border-border rounded-md text-xs font-medium text-foreground/80 transition-all"
                            >
                                <Code2 className="w-3.5 h-3.5 text-primary" />
                                <span className="capitalize">{selectedLanguage}</span>
                                <ChevronDown className="w-3 h-3 text-muted-foreground ml-0.5" />
                            </button>
                            {isLangDropdownOpen && (
                                <>
                                    <div className="fixed inset-0 z-10" onClick={() => setIsLangDropdownOpen(false)} />
                                    <div className="absolute top-full left-0 mt-1.5 bg-card border border-border rounded-xl shadow-2xl overflow-hidden z-20 min-w-[140px]">
                                        {availableLanguages.map(lang => (
                                            <button
                                                key={lang}
                                                onClick={() => {
                                                    setSelectedLanguage(lang);
                                                    setIsLangDropdownOpen(false);
                                                    let template = '';
                                                    if (assignment.template_code) {
                                                        try {
                                                            const templates = typeof assignment.template_code === 'string'
                                                                ? JSON.parse(assignment.template_code)
                                                                : assignment.template_code;
                                                            template = templates[lang];
                                                        } catch { /* ignore */ }
                                                    }
                                                    codeRef.current = template || `# Write your ${lang} code here\n`;
                                                    editorRef.current?.setValue(codeRef.current);
                                                }}
                                                className={`w-full text-left px-4 py-2.5 text-xs font-medium capitalize hover:bg-foreground/5 transition-colors ${selectedLanguage === lang ? 'text-primary bg-primary/5' : 'text-foreground/80'}`}
                                            >
                                                {lang}
                                            </button>
                                        ))}
                                    </div>
                                </>
                            )}
                        </div>
                        <div className="flex items-center gap-3 text-muted-foreground">
                            <Settings className="w-4 h-4 cursor-pointer hover:text-foreground/80 transition-colors" />
                        </div>
                    </div>

                    {/* Monaco Editor */}
                    <div className="flex-1 overflow-hidden border-b-2 border-border">
                        <Editor
                            height="100%"
                            theme="vs-dark"
                            language={selectedLanguage === 'c++' ? 'cpp' : selectedLanguage}
                            onMount={(editor) => {
                                editorRef.current = editor;
                                if (codeRef.current) editor.setValue(codeRef.current);
                                // Record keystroke events + periodic code snapshots for replay
                                editor.onDidChangeModelContent(e => {
                                    if (replayLogRef.current.startedAt === 0) return;
                                    const t = Date.now() - replayLogRef.current.startedAt;
                                    for (const change of e.changes) {
                                        const ins = change.text.length;
                                        const del = change.rangeLength;
                                        if (replayLogRef.current.events.length < 10000) {
                                            replayLogRef.current.events.push({ t, ins, del });
                                        }
                                        // Flag suspicious pastes (100+ chars inserted at once after 5s)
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
                            onChange={(value) => { codeRef.current = value || ''; }}
                            options={{
                                minimap: { enabled: false },
                                fontSize: 13,
                                lineNumbers: 'on',
                                roundedSelection: true,
                                scrollBeyondLastLine: false,
                                cursorStyle: 'line',
                                automaticLayout: true,
                                padding: { top: 16, bottom: 16 },
                                fontFamily: "'Fira Code', 'Cascadia Code', 'JetBrains Mono', monospace",
                                fontLigatures: true,
                                lineHeight: 22,
                                renderLineHighlight: 'gutter',
                                smoothScrolling: true,
                                cursorSmoothCaretAnimation: 'off',
                                bracketPairColorization: { enabled: true },
                                guides: { bracketPairs: true, indentation: true },
                                wordWrap: 'on',
                            }}
                        />
                    </div>

                    {/* Console Panel */}
                    <div
                        className="bg-card border-t-2 border-border flex flex-col shrink-0 transition-all duration-200"
                        style={{ height: consoleOpen ? '260px' : '42px' }}
                    >
                        {/* Console Header */}
                        <div
                            className="h-[42px] flex items-center justify-between px-3 cursor-pointer select-none shrink-0 hover:bg-foreground/[0.02] transition-colors"
                            onClick={() => setConsoleOpen(!consoleOpen)}
                        >
                            <div className="flex items-center gap-1">
                                <button
                                    className={`flex items-center gap-1.5 px-3 py-1 rounded text-xs font-medium transition-colors ${consoleOpen && consoleTab === 'testcase' ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
                                    onClick={(e) => { e.stopPropagation(); setConsoleOpen(true); setConsoleTab('testcase'); }}
                                >
                                    <Terminal className="w-3.5 h-3.5" />
                                    Test Cases
                                </button>
                                <button
                                    className={`flex items-center gap-1.5 px-3 py-1 rounded text-xs font-medium transition-colors ${consoleOpen && consoleTab === 'result' ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
                                    onClick={(e) => { e.stopPropagation(); setConsoleOpen(true); setConsoleTab('result'); }}
                                >
                                    <BookOpen className="w-3.5 h-3.5" />
                                    Result
                                    {testResults.length > 0 && (
                                        <span className={`w-1.5 h-1.5 rounded-full ml-1 ${testResults.every(r => r.status === 'Passed') ? 'bg-emerald-500' : 'bg-red-500'}`} />
                                    )}
                                </button>
                            </div>
                            <div className="text-muted-foreground/50">
                                {consoleOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                            </div>
                        </div>

                        {/* Console Body */}
                        {consoleOpen && (
                            <div className="flex-1 overflow-hidden flex flex-col bg-background/50 border-t border-border">
                                {consoleTab === 'testcase' ? (
                                    <div className="flex-1 overflow-auto p-4" style={{ scrollbarWidth: 'thin', scrollbarColor: 'var(--border) transparent' }}>
                                        <div className="flex items-center gap-2 mb-4">
                                            {sampleCases.map((_: any, idx: number) => (
                                                <button
                                                    key={idx}
                                                    onClick={() => setSelectedTestCaseIdx(idx)}
                                                    className={`px-3 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${selectedTestCaseIdx === idx
                                                        ? 'bg-foreground/10 text-foreground border border-border'
                                                        : 'text-foreground/40 hover:text-foreground'
                                                        }`}
                                                >
                                                    Case {idx + 1}
                                                </button>
                                            ))}
                                        </div>
                                        {sampleCases[selectedTestCaseIdx] && (
                                            <div>
                                                <p className="text-[10px] text-muted-foreground uppercase tracking-wider font-semibold mb-1.5">Input</p>
                                                <pre className="bg-foreground/[0.02] border border-border rounded-lg p-3 font-mono text-xs text-foreground/70 whitespace-pre-wrap">
                                                    {sampleCases[selectedTestCaseIdx].input}
                                                </pre>
                                            </div>
                                        )}
                                    </div>
                                ) : (
                                    <div className="flex-1 overflow-auto p-4" style={{ scrollbarWidth: 'thin', scrollbarColor: 'var(--border) transparent' }}>
                                        {testResults.length > 0 ? (
                                            <>
                                                <div className="flex items-center justify-between mb-4">
                                                    <div>
                                                        <h3 className={`text-sm font-bold ${testResults.every(r => r.status === 'Passed') ? 'text-emerald-500' : 'text-red-500'}`}>
                                                            {testResults.every(r => r.status === 'Passed') ? '✓ Accepted' : '✗ Wrong Answer'}
                                                        </h3>
                                                        <p className="text-[10px] text-muted-foreground mt-0.5">
                                                            {testResults.filter(r => r.status === 'Passed').length}/{testResults.length} passed · {testResults[0]?.runtime}
                                                        </p>
                                                    </div>
                                                    <div className="flex gap-1.5">
                                                        {testResults.map((res: any, idx: number) => (
                                                            <button
                                                                key={idx}
                                                                onClick={() => setSelectedTestCaseIdx(idx)}
                                                                className={`w-7 h-7 rounded-md flex items-center justify-center transition-all border ${selectedTestCaseIdx === idx ? 'border-border bg-foreground/10' : 'border-transparent hover:bg-foreground/5'}`}
                                                            >
                                                                <span className={`w-2 h-2 rounded-full ${res.status === 'Passed' ? 'bg-emerald-500' : 'bg-red-500'}`} />
                                                            </button>
                                                        ))}
                                                    </div>
                                                </div>
                                                {testResults[selectedTestCaseIdx] && (
                                                    <div className="space-y-3">
                                                        <div className="grid grid-cols-2 gap-3">
                                                            <div>
                                                                <p className="text-[10px] text-muted-foreground uppercase tracking-wider font-semibold mb-1.5">Input</p>
                                                                <pre className="bg-card border border-border rounded-lg p-3 font-mono text-xs text-foreground/80 whitespace-pre-wrap max-h-20 overflow-auto">
                                                                    {testResults[selectedTestCaseIdx].input}
                                                                </pre>
                                                            </div>
                                                            <div>
                                                                <p className="text-[10px] text-muted-foreground uppercase tracking-wider font-semibold mb-1.5">Your Output</p>
                                                                <pre className={`rounded-lg p-3 border font-mono text-xs whitespace-pre-wrap max-h-20 overflow-auto ${testResults[selectedTestCaseIdx].status === 'Passed' ? 'bg-emerald-500/5 border-emerald-500/20 text-emerald-500' : 'bg-red-500/5 border-red-500/20 text-red-500'}`}>
                                                                    {testResults[selectedTestCaseIdx].actual}
                                                                </pre>
                                                            </div>
                                                        </div>
                                                        <div>
                                                            <p className="text-[10px] text-muted-foreground uppercase tracking-wider font-semibold mb-1.5">Expected</p>
                                                            <pre className="bg-card border border-border rounded-lg p-3 font-mono text-xs text-foreground/80 whitespace-pre-wrap max-h-20 overflow-auto">
                                                                {testResults[selectedTestCaseIdx].expected}
                                                            </pre>
                                                        </div>
                                                        {testResults[selectedTestCaseIdx].error && (
                                                            <div>
                                                                <p className="text-[10px] text-red-500 uppercase tracking-wider font-semibold mb-1.5">Stderr / Error</p>
                                                                <pre className="bg-red-500/5 border border-red-500/20 rounded-lg p-3 font-mono text-xs text-red-500 whitespace-pre-wrap max-h-24 overflow-auto">
                                                                    {testResults[selectedTestCaseIdx].error}
                                                                </pre>
                                                            </div>
                                                        )}
                                                    </div>
                                                )}
                                            </>
                                        ) : (
                                            <div className="flex flex-col items-center justify-center h-full py-6 gap-2">
                                                <Play className="w-8 h-8 text-muted-foreground/20" />
                                                <p className="text-xs text-muted-foreground/60">Run your code to see results</p>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Success Modal */}
            {showSuccessModal && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
                    <div className="absolute inset-0 bg-background/80 backdrop-blur-sm" onClick={() => setShowSuccessModal(false)} />
                    <div className="relative bg-card w-full max-w-md rounded-2xl border border-emerald-500/25 overflow-hidden shadow-2xl z-10">
                        <div className="h-0.5 bg-gradient-to-r from-transparent via-emerald-500 to-transparent" />
                        <div className="absolute -top-20 -right-20 w-48 h-48 bg-emerald-500/8 rounded-full blur-3xl pointer-events-none" />
                        <div className="absolute top-8 left-8 text-emerald-500/10 rotate-12 animate-pulse"><PartyPopper className="w-6 h-6" /></div>
                        <div className="absolute top-20 right-10 text-primary/10 -rotate-12 animate-pulse" style={{ animationDelay: '0.7s' }}><PartyPopper className="w-8 h-8" /></div>
                        <div className="p-8 text-center relative">
                            <div className="relative mb-6 inline-block">
                                <div className="w-20 h-20 bg-emerald-500/10 border border-emerald-500/25 rounded-2xl flex items-center justify-center mx-auto">
                                    <Trophy className="w-10 h-10 text-emerald-500" />
                                </div>
                                <div className="absolute -top-2 -right-2 bg-primary p-1.5 rounded-lg border-2 border-card">
                                    <Sparkles className="w-3.5 h-3.5 text-white" />
                                </div>
                            </div>
                            <h2 className="text-2xl font-bold text-foreground mb-2">Accepted!</h2>
                            <p className="text-muted-foreground text-sm mb-1">All test cases passed</p>
                            <p className="text-muted-foreground/60 text-xs mb-8">Solved <span className="text-foreground font-medium">{assignment.title}</span></p>
                            <div className="grid grid-cols-2 gap-3">
                                <button
                                    onClick={() => navigate(`/dashboard/classroom/${assignment.classroom_id}`)}
                                    className="col-span-2 py-3 bg-emerald-500 hover:brightness-110 text-white rounded-xl font-semibold text-sm transition-all flex items-center justify-center gap-2"
                                >
                                    <Rocket className="w-4 h-4" />
                                    Go to Classroom
                                </button>
                                <button onClick={() => setShowSuccessModal(false)} className="py-3 bg-foreground/5 hover:bg-foreground/10 text-muted-foreground hover:text-foreground rounded-xl text-xs font-medium transition-all">
                                    Review Code
                                </button>
                                <button onClick={() => { setShowSuccessModal(false); setActiveTab('submissions'); }} className="py-3 bg-foreground/5 hover:bg-foreground/10 text-muted-foreground hover:text-foreground rounded-xl text-xs font-medium transition-all">
                                    View Submissions
                                </button>
                            </div>
                        </div>
                        <button onClick={() => setShowSuccessModal(false)} className="absolute top-4 right-4 p-1.5 text-muted-foreground/40 hover:text-foreground transition-colors">
                            <X className="w-5 h-5" />
                        </button>
                    </div>
                </div>
            )}

            {/* Code Viewer Modal */}
            {showCodeModal && selectedSubmission && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
                    <div className="absolute inset-0 bg-background/80 backdrop-blur-sm" onClick={() => setShowCodeModal(false)} />
                    <div className="relative bg-card w-full max-w-4xl h-[82vh] rounded-2xl border border-border overflow-hidden z-10 shadow-2xl flex flex-col">
                        {/* Header */}
                        <div className="px-6 py-4 bg-foreground/[0.02] border-b border-border flex items-center justify-between shrink-0">
                            <div className="flex items-center gap-4">
                                <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${selectedSubmission.verdict === 'Accepted' ? 'bg-emerald-500/10 text-emerald-500' : 'bg-red-500/10 text-red-500'}`}>
                                    {selectedSubmission.verdict === 'Accepted' ? <CheckCircle2 className="w-5 h-5" /> : <XCircle className="w-5 h-5" />}
                                </div>
                                <div>
                                    <div className="flex items-center gap-2">
                                        <h2 className="font-bold text-foreground">{selectedSubmission.verdict}</h2>
                                        <span className="text-[10px] bg-foreground/5 border border-border text-muted-foreground px-2 py-0.5 rounded font-medium uppercase">{selectedSubmission.language}</span>
                                    </div>
                                    <p className="text-[11px] text-muted-foreground/60 mt-0.5">{new Date(selectedSubmission.submitted_at).toLocaleString()}</p>
                                </div>
                            </div>
                            <div className="flex items-center gap-6">
                                <div className="text-right">
                                    <p className="text-lg font-bold text-foreground font-mono">{selectedSubmission.score}<span className="text-muted-foreground/40 text-sm">/{selectedSubmission.total_points}</span></p>
                                    <p className="text-[10px] text-muted-foreground/60">Score</p>
                                </div>
                                <button onClick={() => setShowCodeModal(false)} className="p-2 text-muted-foreground/40 hover:text-foreground transition-colors">
                                    <X className="w-5 h-5" />
                                </button>
                            </div>
                        </div>
                        {/* Code */}
                        <div className="flex-1 overflow-hidden relative">
                            <Editor
                                height="100%"
                                theme="vs-dark"
                                language={selectedSubmission.language === 'c++' ? 'cpp' : selectedSubmission.language}
                                value={selectedSubmission.code}
                                options={{
                                    minimap: { enabled: false },
                                    fontSize: 14,
                                    readOnly: true,
                                    scrollBeyondLastLine: false,
                                    automaticLayout: true,
                                    padding: { top: 16, bottom: 16 },
                                    fontFamily: "'Fira Code', 'Cascadia Code', monospace",
                                    fontLigatures: true,
                                    lineHeight: 22,
                                }}
                            />
                            <div className="absolute top-3 right-6 px-3 py-1 bg-foreground/5 border border-border rounded-lg backdrop-blur-sm">
                                <span className="text-[10px] text-muted-foreground font-medium">Read Only</span>
                            </div>
                        </div>
                        {/* Footer */}
                        <div className="px-6 py-4 bg-foreground/[0.02] border-t border-border flex items-center justify-between shrink-0">
                            <div className="flex items-center gap-6 text-sm text-muted-foreground/60">
                                <span className="flex items-center gap-2"><Clock className="w-4 h-4" />{selectedSubmission.execution_time ? (selectedSubmission.execution_time * 1000).toFixed(0) : 0} ms</span>
                                <span className="flex items-center gap-2"><Cpu className="w-4 h-4" />{(selectedSubmission.memory_used / 1024).toFixed(1)} MB</span>
                            </div>
                            <div className="flex items-center gap-3">
                                {selectedSubmission.replay_log && (() => {
                                    const parsed = typeof selectedSubmission.replay_log === 'string'
                                        ? (() => { try { return JSON.parse(selectedSubmission.replay_log); } catch { return null; } })()
                                        : selectedSubmission.replay_log;
                                    return parsed?.snapshots?.length > 0 ? (
                                        <button
                                            onClick={() => {
                                                setPlaybackData(parsed);
                                                setShowPlayback(true);
                                                setShowCodeModal(false);
                                            }}
                                            className="px-5 py-2 bg-foreground/5 hover:bg-foreground/10 border border-border text-foreground rounded-lg font-semibold text-xs transition-all flex items-center gap-2"
                                        >
                                            <Film className="w-3.5 h-3.5 text-primary" />
                                            Watch Replay
                                        </button>
                                    ) : null;
                                })()}
                                <button
                                    onClick={() => {
                                        codeRef.current = selectedSubmission.code;
                                        editorRef.current?.setValue(selectedSubmission.code);
                                        setSelectedLanguage(selectedSubmission.language);
                                        setShowCodeModal(false);
                                        toast.success('Code restored to editor!');
                                    }}
                                    className="px-5 py-2 bg-primary hover:brightness-110 text-white rounded-lg font-semibold text-xs transition-all flex items-center gap-2"
                                >
                                    <Play className="w-3.5 h-3.5 fill-white" />
                                    Restore to Editor
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Code Playback Modal */}
            {showPlayback && playbackData && (
                <CodePlayback
                    replayLog={playbackData}
                    language={selectedSubmission?.language || selectedLanguage}
                    onClose={() => setShowPlayback(false)}
                />
            )}
        </div>
    );
};

/**
 * Server-authoritative elapsed timer.
 *
 * - initialSeconds: bootstrapped from the server (POST /session → elapsed_seconds).
 *   While null (still loading) renders a dimmed placeholder.
 * - Counts up client-side using a setInterval from the server baseline.
 * - localStorage is kept in sync every tick as a last-resort fallback for
 *   the rare case where the server is unreachable on first load.
 * - The actual PAUSE is handled by the parent component on unmount
 *   (calls POST /session/pause); this component just renders.
 */
const ElapsedTimer = ({
    assignmentId,
    initialSeconds,
    durationMinutes,
    onExpire,
}: {
    assignmentId: number;
    /** Elapsed seconds coming from the server. null = still fetching. */
    initialSeconds: number | null;
    durationMinutes?: number;
    onExpire?: () => void;
}) => {
    const onExpireRef = useRef(onExpire);
    useEffect(() => { onExpireRef.current = onExpire; }, [onExpire]);

    const baseRef = useRef<number>(0);
    const sessionStartRef = useRef<number>(Date.now());
    const [elapsed, setElapsed] = useState<number>(0);
    const [ready, setReady] = useState(false);

    useEffect(() => {
        if (initialSeconds === null) return; // waiting for server response

        // Server value is the ground truth; localStorage is the fallback.
        const localFallback = parseInt(
            localStorage.getItem(`assignment_elapsed_${assignmentId}`) || '0', 10
        );
        const base = initialSeconds >= 0 ? initialSeconds : localFallback;
        baseRef.current = base;
        sessionStartRef.current = Date.now();
        setElapsed(base);
        setReady(true);

        // If already at/past the limit (e.g. came back after expiry), fire immediately.
        if (durationMinutes && base >= durationMinutes * 60) {
            onExpireRef.current?.();
            return;
        }

        const intervalId = setInterval(() => {
            const sessionSecs = Math.floor((Date.now() - sessionStartRef.current) / 1000);
            const total = baseRef.current + sessionSecs;
            setElapsed(total);
            // Keep localStorage in sync as offline/error fallback.
            localStorage.setItem(`assignment_elapsed_${assignmentId}`, String(total));
            if (durationMinutes && total >= durationMinutes * 60) {
                clearInterval(intervalId);
                onExpireRef.current?.();
            }
        }, 1000);

        return () => clearInterval(intervalId);

        // Re-run only when the server gives us a fresh seed or the assignment changes.
    }, [initialSeconds, assignmentId]);

    if (!ready) {
        return (
            <div className="flex items-center gap-1.5 text-xs font-mono font-medium text-muted-foreground/30" title="Loading...">
                <Clock className="w-3.5 h-3.5" />
                <span>--:--</span>
            </div>
        );
    }

    const nearLimit = durationMinutes ? elapsed >= durationMinutes * 60 * 0.9 : false;
    const formatted = fmtTime(elapsed);

    return (
        <div
            className={`flex items-center gap-1.5 text-xs font-mono font-medium ${nearLimit ? 'text-red-500 animate-pulse' : 'text-muted-foreground'
                }`}
            title={durationMinutes ? `${durationMinutes} min limit` : 'Time spent on assignment'}
        >
            <Clock className="w-3.5 h-3.5" />
            <span>{formatted}</span>
            {durationMinutes && <span className="text-[10px] opacity-60">/ {fmtTime(durationMinutes * 60)}</span>}
        </div>
    );
};

export default SolveAssignment;
