import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useParams, Routes, Route, Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { API_BASE_URL, API_ENDPOINTS, apiRequest } from '../src/api';
import { socketService } from '../src/socket';
import {
  BookOpen,
  Users,
  Plus,
  Settings,
  LogOut,
  Terminal,
  Calendar,
  Trophy,
  Clock,
  ChevronRight,
  ChevronDown,
  RefreshCw,
  Trash2,
  Loader,
  X,
  AlertTriangle,
  Copy,
  ListTodo,
  FileText,
  Rocket,
  Sparkles,
  BrainCircuit,
  CheckCircle2,
  Key,
  Upload,
  Wand2,
  ChevronUp,
  Zap,
  Globe,
  Bot,
  ChevronLeft,
  Code2,
  LayoutDashboard,
  Lock,
  LockOpen,
  Archive,
  Eye,
  EyeOff,
  Film
} from 'lucide-react';
import { useAuth } from '../src/AuthContext';
import Sidebar from './Sidebar';
import CodeReplayViewer from './CodeReplayViewer';
import { motion, AnimatePresence } from 'framer-motion';


interface User {
  id: number;
  email: string;
  full_name: string;
  role: 'student' | 'teacher';
  avatar_url?: string;
  created_at: string;
}

interface Batch {
  id: number;
  classroom_id: number;
  name: string;
  description: string;
  join_code: string;
  student_count?: number;
  created_at: string;
}

interface StudentDashboardData {
  enrolled_classes: Array<{
    id: number;
    name: string;
    teacher_name: string;
    progress: number;
    pending_assignments: number;
    total_assignments: number;
    batch_name?: string;
    batch_id?: number;
  }>;
  stats: {
    enrolled_classes: number;
    completed_assignments: number;
    average_progress: number;
  };
}

interface TeacherDashboardData {
  classrooms: Array<{
    id: number;
    name: string;
    description: string;
    student_count: number;
    assignment_count: number;
    batch_count: number;
    recent_students?: Array<{ id: number; full_name: string }>;
    created_at: string;
  }>;
  stats: {
    total_classrooms: number;
    total_students: number;
    total_assignments: number;
    total_batches: number;
  };
}

import { useTheme } from '../src/ThemeContext';
import { Sun, Moon } from 'lucide-react';

const Dashboard: React.FC = () => {
  const { user, logout, token } = useAuth();
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const [isLoading, setIsLoading] = useState(true);
  const [dashboardData, setDashboardData] = useState<StudentDashboardData | TeacherDashboardData | null>(null);
  // Ref so socket effect can read latest dashboardData without being in its dep array
  const dashboardDataRef = useRef<StudentDashboardData | TeacherDashboardData | null>(null);
  const [error, setError] = useState('');
  const [modalType, setModalType] = useState<'classroom' | 'batch' | 'join' | null>(null);
  const [selectedClassroomId, setSelectedClassroomId] = useState<number | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deletingClassroomId, setDeletingClassroomId] = useState<number | null>(null);
  const [isCreatingClassroom, setIsCreatingClassroom] = useState(false);
  const [isCreatingBatch, setIsCreatingBatch] = useState(false);
  const [isDeletingClassroom, setIsDeletingClassroom] = useState(false);
  const [isJoiningClassroom, setIsJoiningClassroom] = useState(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [currentTime, setCurrentTime] = useState(() => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));

  useEffect(() => {
    const tick = () => setCurrentTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    const timerId = setInterval(tick, 1000);
    return () => clearInterval(timerId);
  }, []);

  useEffect(() => {
    if (!user || !token) {
      navigate('/login');
      return;
    }

    fetchDashboardData();
  }, [user, token, navigate]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Socket.io for Real-time Updates
  useEffect(() => {
    if (!user) return;

    // connect() establishes the socket (or reuses an existing connected one)
    const socket = socketService.connect(user.id, user.role);

    // Joins all relevant rooms. Called immediately if already connected,
    // and re-called on every reconnect so rooms are never lost.
    // Uses dashboardDataRef so this callback doesn't go stale between renders.
    const joinRooms = () => {
      socket.emit('join_user', { user_id: user.id });
      const data = dashboardDataRef.current;
      if (user.role === 'teacher' && data && 'classrooms' in data) {
        data.classrooms.forEach(classroom => {
          socket.emit('join_classroom', { classroom_id: classroom.id, role: 'teacher' });
        });
      } else if (user.role === 'student' && data && 'enrolled_classes' in data) {
        data.enrolled_classes.forEach(cls => {
          socket.emit('join_classroom', { classroom_id: cls.id, role: 'student' });
          if (cls.batch_id) {
            socket.emit('join_batch', { batch_id: cls.batch_id });
          }
        });
      }
    };

    // Register reconnect handler first, then join immediately if already up
    socket.on('connect', joinRooms);
    if (socket.connected) {
      joinRooms();
    }

    const refresh = () => fetchDashboardData(true);
    const handlers: Record<string, (d: any) => void> = {
      student_joined: d => { toast.success(`${d.student_name} just joined your classroom!`, { icon: '👋', duration: 5000 }); refresh(); },
      classroom_created: refresh,
      classroom_updated: refresh,
      classroom_deleted: () => { toast.error('A classroom was deleted.'); refresh(); },
      assignment_created: d => { toast.success(`New assignment: ${d.title}`, { icon: '📝' }); refresh(); },
      assignment_updated: d => { toast.success(`Assignment updated: ${d.title}`, { icon: '📝' }); refresh(); },
      assignment_deleted: () => { toast.error('An assignment was deleted.', { icon: '🗑️' }); refresh(); },
      submission_received: d => {
        toast.success(user.role === 'teacher' ? `New submission from ${d.student_name}: ${d.verdict}` : `Your submission was processed: ${d.verdict}`, { icon: user.role === 'teacher' ? '🚀' : '✅' });
        refresh();
      },
      batch_assigned: d => { toast.success(`You have been assigned to ${d.batch_name} in ${d.classroom_name}`, { icon: '🏷️' }); refresh(); },
    };
    Object.entries(handlers).forEach(([ev, fn]) => socket.on(ev, fn));

    return () => {
      socket.off('connect', joinRooms);
      Object.entries(handlers).forEach(([ev, fn]) => socket.off(ev, fn));
    };
  }, [user]); // Only re-run when the user changes; dashboardData is accessed via ref

  // Keep ref in sync with state so socket callbacks always see latest data.
  // Also re-join rooms whenever new data arrives (e.g. after initial load or
  // after a silent refetch that adds new classrooms/batches) — emitting
  // join_classroom multiple times is idempotent on the server side.
  useEffect(() => {
    dashboardDataRef.current = dashboardData;
    if (!dashboardData || !user) return;
    const socket = socketService.getSocket();
    if (!socket?.connected) return;
    socket.emit('join_user', { user_id: user.id });
    if (user.role === 'teacher' && 'classrooms' in dashboardData) {
      dashboardData.classrooms.forEach(c =>
        socket.emit('join_classroom', { classroom_id: c.id, role: 'teacher' })
      );
    } else if (user.role === 'student' && 'enrolled_classes' in dashboardData) {
      dashboardData.enrolled_classes.forEach(cls => {
        socket.emit('join_classroom', { classroom_id: cls.id, role: 'student' });
        if (cls.batch_id) socket.emit('join_batch', { batch_id: cls.batch_id });
      });
    }
  }, [dashboardData]);

  const fetchDashboardData = async (silent = false) => {
    if (!token) return;

    try {
      if (!silent) setIsLoading(true);
      const endpoint = user?.role === 'student'
        ? API_ENDPOINTS.DASHBOARD.STUDENT
        : API_ENDPOINTS.DASHBOARD.TEACHER;

      const data = await apiRequest(endpoint, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      setDashboardData(data);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Failed to load dashboard data');
    } finally {
      if (!silent) setIsLoading(false);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const handleCreateClassroom = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const name = formData.get('name') as string;
    const description = formData.get('description') as string;

    setIsCreatingClassroom(true);
    try {
      const response = await apiRequest(API_ENDPOINTS.CLASSROOMS.CREATE, {
        method: 'POST',
        body: { name, description }
      });

      // Update dashboard data locally
      if (dashboardData && 'classrooms' in dashboardData) {
        const newClassroom = {
          ...response.classroom,
          student_count: 0,
          assignment_count: 0,
          batch_count: 0
        };
        setDashboardData({
          ...dashboardData,
          classrooms: [...dashboardData.classrooms, newClassroom],
          stats: {
            ...dashboardData.stats,
            total_classrooms: dashboardData.stats.total_classrooms + 1
          }
        });
      }

      toast.success('Classroom created successfully!');
      setModalType(null);
    } catch (error: any) {
      toast.error(error.message || 'Error creating classroom');
    } finally {
      setIsCreatingClassroom(false);
    }
  };

  const handleJoinClassroom = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const joinCode = formData.get('join_code') as string;

    setIsJoiningClassroom(true);
    try {
      await apiRequest(API_ENDPOINTS.BATCHES.JOIN, {
        method: 'POST',
        body: { join_code: joinCode }
      });
      toast.success('Successfully joined the class section!');
      setModalType(null);
      fetchDashboardData();
    } catch (error: any) {
      toast.error(error.message || 'Invalid join code. Please check and try again.');
    } finally {
      setIsJoiningClassroom(false);
    }
  };

  const handleCreateBatch = async (e: React.FormEvent<HTMLFormElement>, classroomId: number) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const name = formData.get('name') as string;

    setIsCreatingBatch(true);
    try {
      await apiRequest(API_ENDPOINTS.BATCHES.CREATE(classroomId), {
        method: 'POST',
        body: { name }
      });

      // Update dashboard data locally
      if (dashboardData && 'classrooms' in dashboardData) {
        setDashboardData({
          ...dashboardData,
          classrooms: dashboardData.classrooms.map(classroom =>
            classroom.id === classroomId
              ? { ...classroom, batch_count: classroom.batch_count + 1 }
              : classroom
          ),
          stats: {
            ...dashboardData.stats,
            total_batches: dashboardData.stats.total_batches + 1
          }
        });
      }

      toast.success('Batch created successfully!');
      setModalType(null);
      // If we're in a classroom console, the child should refetch
    } catch (error: any) {
      toast.error(error.message || 'Error creating batch');
    } finally {
      setIsCreatingBatch(false);
    }
  };

  const handleDeleteClassroom = (id: number) => {
    setDeletingClassroomId(id);
    setShowDeleteConfirm(true);
  };

  const confirmDeleteClassroom = async () => {
    if (!deletingClassroomId || !token) return;

    setIsDeletingClassroom(true);

    try {
      const response = await apiRequest(API_ENDPOINTS.CLASSROOMS.DELETE(deletingClassroomId), {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      // Update dashboard data locally
      if (dashboardData && 'classrooms' in dashboardData) {
        const deletedClassroom = dashboardData.classrooms.find(c => c.id === deletingClassroomId);
        setDashboardData({
          ...dashboardData,
          classrooms: dashboardData.classrooms.filter(classroom => classroom.id !== deletingClassroomId),
          stats: {
            ...dashboardData.stats,
            total_classrooms: dashboardData.stats.total_classrooms - 1,
            total_students: dashboardData.stats.total_students - (deletedClassroom?.student_count || 0),
            total_assignments: dashboardData.stats.total_assignments - (deletedClassroom?.assignment_count || 0),
            total_batches: dashboardData.stats.total_batches - (deletedClassroom?.batch_count || 0),
          }
        });
      }

      toast.success('Classroom deleted successfully!');
      setShowDeleteConfirm(false);
      setDeletingClassroomId(null);
      // Let the child component know it needs to reset view if deleted class was active
      fetchDashboardData();
    } catch (error: any) {
      toast.error(error.message || 'Error deleting classroom');
    } finally {
      setIsDeletingClassroom(false);
    }
  };

  const cancelDelete = () => {
    setShowDeleteConfirm(false);
    setDeletingClassroomId(null);
  };

  // Add keyboard support for modals
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (showDeleteConfirm) {
          cancelDelete();
        } else if (modalType) {
          setModalType(null);
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [modalType, showDeleteConfirm]);

  if (!user) {
    return (
      <div className="min-h-screen bg-foreground/[0.03] flex items-center justify-center">
        <div className="text-center">
          <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-foreground/[0.03] flex items-center justify-center">
        <div className="text-center">
          <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-muted-foreground">Loading dashboard...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-foreground/[0.03] flex items-center justify-center">
        <div className="text-center">
          <div className="w-16 h-16 bg-red-500/10 rounded-full flex items-center justify-center mx-auto mb-4">
            <RefreshCw className="w-8 h-8 text-red-500" />
          </div>
          <h2 className="text-xl font-semibold text-foreground mb-2">Error Loading Dashboard</h2>
          <p className="text-muted-foreground mb-4">{error}</p>
          <button
            onClick={() => fetchDashboardData()}
            className="bg-primary text-white px-4 py-2 rounded-lg hover:bg-primary/80 transition-colors"
          >
            Try Again
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-[100dvh] bg-background text-foreground selection:bg-primary selection:text-white transition-colors duration-300 relative overflow-hidden">
      {/* Dynamic Background Elements */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-primary/5 blur-[120px] rounded-full animate-pulse" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-indigo-500/5 blur-[120px] rounded-full animate-pulse delay-700" />
        <div className="absolute top-[20%] right-[10%] w-px h-[60%] bg-gradient-to-b from-transparent via-primary/10 to-transparent" />
        <div className="absolute bottom-[20%] left-[10%] w-px h-[60%] bg-gradient-to-b from-transparent via-indigo-500/10 to-transparent" />
      </div>

      <Sidebar
        user={user}
        onLogout={handleLogout}
        onJoinClassroom={() => setModalType('join')}
        onCreateClassroom={() => setModalType('classroom')}
      />

      <div className="flex-1 flex flex-col min-w-0 relative overflow-hidden">
        <header className="bg-background/40 backdrop-blur-3xl border-2 border-white/10 mx-6 mt-6 rounded-[2rem] sticky top-6 z-40 transition-all duration-300 shadow-[0_20px_40px_-15px_rgba(0,0,0,0.1)]">
          <div className="max-w-[1600px] mx-auto px-8">
            <div className="flex justify-between items-center h-20">
              <div className="flex items-center gap-6">
                <div className="lg:hidden bg-primary/10 p-3 rounded-2xl border border-primary/20">
                  <LayoutDashboard className="w-6 h-6 text-primary" />
                </div>
                <div>
                  <h1 className="text-[10px] font-black uppercase tracking-[0.3em] text-foreground/20 mb-1 leading-none">
                    Dashboard
                  </h1>
                  <div className="flex items-center gap-3">
                    <div className="w-2.5 h-2.5 bg-emerald-500 rounded-full animate-pulse shadow-[0_0_12_rgba(16,185,129,0.5)]" />
                    <span className="text-xl font-black text-foreground tracking-tight uppercase">
                      {user?.role === 'teacher' ? 'Teacher Dashboard' : 'Student Dashboard'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-6">
                <motion.button
                  whileHover={{ scale: 1.1, backgroundColor: 'rgba(var(--primary-rgb), 0.1)' }}
                  whileTap={{ scale: 0.9 }}
                  onClick={toggleTheme}
                  className="p-3.5 rounded-2xl bg-foreground/[0.03] text-foreground/40 hover:text-primary transition-all border-2 border-white/10 shadow-inner"
                >
                  {theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
                </motion.button>

                <div className="relative" ref={dropdownRef}>
                  <motion.div
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                    className="flex items-center gap-3 cursor-pointer p-2 pr-5 bg-foreground/[0.03] hover:bg-foreground/[0.06] border-2 border-white/10 rounded-2xl transition-all shadow-sm group"
                  >
                    <div className="relative">
                      <img
                        src={`https://ui-avatars.com/api/?name=${encodeURIComponent(user.full_name)}&background=3b82f6&color=ffffff`}
                        alt="Avatar"
                        className="w-10 h-10 rounded-xl shadow-xl border-2 border-white/15 group-hover:scale-105 transition-transform"
                      />
                      <div className="absolute -bottom-1 -right-1 w-3.5 h-3.5 bg-emerald-500 border-2 border-background rounded-full" />
                    </div>
                    <ChevronDown className={`w-4 h-4 text-foreground/20 transition-transform duration-300 ${isDropdownOpen ? 'rotate-180' : ''}`} />
                  </motion.div>

                  <AnimatePresence>
                    {isDropdownOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: 15, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 15, scale: 0.95 }}
                        className="absolute right-0 mt-6 w-72 bg-card/95 border border-white/10 rounded-[2.5rem] shadow-[0_40px_80px_-20px_rgba(0,0,0,0.3)] p-4 z-50 backdrop-blur-3xl ring-1 ring-white/5"
                      >
                        <div className="px-6 py-5 border-b-2 border-white/10 mb-4 hover:bg-foreground/[0.02] rounded-3xl transition-colors">
                          <div className="text-[10px] font-black text-foreground/20 uppercase tracking-[0.3em] mb-2">Signed in as</div>
                          <div className="text-base font-black truncate uppercase tracking-tight text-foreground">{user.full_name}</div>
                          <div className="text-[10px] font-bold text-primary/60 uppercase tracking-[0.1em] mt-1">{user.role}</div>
                        </div>
                        <button
                          onClick={handleLogout}
                          className="flex items-center justify-between w-full px-6 py-5 text-red-500 hover:bg-red-500/10 rounded-2xl transition-all font-black text-[11px] uppercase tracking-widest group"
                        >
                          <span className="flex items-center gap-3">
                            <LogOut className="w-5 h-5 group-hover:-translate-x-1 transition-transform" />
                            Sign Out
                          </span>
                          <ChevronRight className="w-4 h-4 opacity-30" />
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* Main Content Area */}
        <main className="flex-1 overflow-y-auto bg-background/50 custom-scrollbar">
          <div className="max-w-7xl mx-auto px-6 lg:px-10 py-10">
            <Routes>
              {['/', 'classroom/:classroomId'].map(path => (
                <Route key={path} path={path} element={
                  user.role === 'student' ? (
                    <StudentDashboard data={dashboardData as StudentDashboardData} user={user} setModalType={setModalType} />
                  ) : (
                    <TeacherDashboard data={dashboardData as TeacherDashboardData} user={user} refetch={fetchDashboardData}
                      modalType={modalType} setModalType={setModalType} selectedClassroomId={selectedClassroomId}
                      setSelectedClassroomId={setSelectedClassroomId} isCreatingClassroom={isCreatingClassroom}
                      isCreatingBatch={isCreatingBatch} handleDeleteClassroom={handleDeleteClassroom} isDeletingClassroom={isDeletingClassroom} />
                  )
                } />
              ))}
            </Routes>
          </div>
        </main>
      </div>

      {/* Join Classroom Modal */}
      {modalType === 'join' && createPortal(
        <div className="fixed inset-0 bg-background/60 backdrop-blur-md flex items-center justify-center p-4 z-[100]">
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            className="bg-card rounded-[2.5rem] shadow-2xl w-full max-w-sm overflow-hidden flex flex-col border border-border animate-in zoom-in-95 duration-300"
          >
            <div className="p-8 border-b border-border flex justify-between items-center bg-foreground/[0.02]">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-primary/10 rounded-2xl flex items-center justify-center text-primary shadow-2xl border border-primary/20">
                  <Key className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-2xl font-black text-foreground uppercase tracking-tight">Join Classroom</h2>
                  <p className="text-[10px] font-black text-foreground/20 uppercase tracking-widest">Enter invite details</p>
                </div>
              </div>
              <button
                onClick={() => setModalType(null)}
                className="p-3 hover:bg-foreground/5 rounded-2xl transition-all text-foreground/20 hover:text-foreground"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <form onSubmit={handleJoinClassroom} className="p-8 space-y-8">
              <div className="space-y-4">
                <label className="text-center block text-[10px] font-black text-foreground/20 uppercase tracking-[0.3em]">Invite Code</label>
                <input
                  name="join_code"
                  type="text"
                  placeholder="000000"
                  required
                  maxLength={6}
                  className="w-full p-8 bg-background/40 border-2 border-border focus:border-primary focus:bg-background/60 rounded-[1.5rem] transition-all font-mono text-4xl text-center uppercase tracking-[0.5em] outline-none text-primary placeholder:text-foreground/5"
                />
                <p className="text-[9px] text-foreground/20 text-center font-black uppercase tracking-widest leading-relaxed">
                  Enter the 6-character invite code <br /> provided by your teacher.
                </p>
              </div>
              <button
                type="submit"
                disabled={isJoiningClassroom}
                className="w-full bg-primary text-white py-6 rounded-2xl font-black uppercase text-xs tracking-[0.3em] hover:bg-primary/80 transition-all shadow-2xl shadow-primary/20 flex items-center justify-center gap-3 disabled:opacity-50 active:scale-95"
              >
                {isJoiningClassroom ? <Loader className="w-4 h-4 animate-spin" /> : <Rocket className="w-4 h-4" />}
                {isJoiningClassroom ? 'Connecting...' : 'Join Classroom'}
              </button>
            </form>
          </motion.div>
        </div>,
        document.body
      )}

      {/* Create Classroom Modal */}
      {modalType === 'classroom' && createPortal(
        <div className="fixed inset-0 bg-background/60 backdrop-blur-md flex items-center justify-center p-4 z-[100]">
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-card rounded-[2.5rem] shadow-2xl w-full max-w-md max-h-[90vh] overflow-hidden flex flex-col border border-border"
          >
            <div className="p-8 border-b border-border flex justify-between items-center bg-foreground/[0.02]">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-primary/10 rounded-2xl flex items-center justify-center text-primary shadow-2xl border border-primary/20">
                  <BookOpen className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-2xl font-black text-foreground uppercase tracking-tight">New Classroom</h2>
                  <p className="text-[10px] font-black text-foreground/20 uppercase tracking-widest">Create a new learning space</p>
                </div>
              </div>
              <button
                onClick={() => setModalType(null)}
                className="p-3 hover:bg-foreground/5 rounded-2xl transition-all text-foreground/20 hover:text-foreground"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <form onSubmit={handleCreateClassroom} className="p-8 space-y-8">
              <div className="space-y-3">
                <label className="text-[10px] font-black text-foreground/20 uppercase tracking-[0.2em] ml-1">Classroom Name</label>
                <input
                  name="name"
                  type="text"
                  placeholder="e.g. Advanced Technical Module"
                  required
                  className="w-full px-8 py-5 bg-background/40 border-2 border-border focus:border-primary focus:bg-background/60 rounded-2xl transition-all font-black text-lg placeholder:text-foreground/5 outline-none text-foreground"
                />
              </div>
              <div className="space-y-3">
                <label className="text-[10px] font-black text-foreground/20 uppercase tracking-[0.2em] ml-1">Description</label>
                <textarea
                  name="description"
                  placeholder="Enter a description for your classroom..."
                  className="w-full px-8 py-5 bg-background/40 border-2 border-border focus:border-primary focus:bg-background/60 rounded-2xl transition-all font-medium placeholder:text-foreground/5 outline-none h-32 resize-none text-foreground/80"
                />
              </div>
              <div className="flex gap-4 pt-4">
                <button
                  type="submit"
                  disabled={isCreatingClassroom}
                  className="flex-[2] bg-primary text-white px-8 py-5 rounded-2xl font-black uppercase text-xs tracking-[0.3em] hover:bg-primary/80 transition-all shadow-2xl shadow-primary/20 flex items-center justify-center gap-3 disabled:opacity-50 active:scale-95"
                >
                  {isCreatingClassroom ? <Loader className="w-4 h-4 animate-spin" /> : <Rocket className="w-4 h-4" />}
                  {isCreatingClassroom ? 'Creating...' : 'Create Classroom'}
                </button>
                <button
                  type="button"
                  onClick={() => setModalType(null)}
                  className="flex-1 px-6 py-5 rounded-2xl border border-border text-foreground/30 font-black uppercase text-[10px] tracking-widest hover:bg-foreground/5 transition-all active:scale-95"
                >
                  Cancel
                </button>
              </div>
            </form>
          </motion.div>
        </div>,
        document.body
      )}

      {/* Create Batch Modal */}
      {modalType === 'batch' && selectedClassroomId && createPortal(
        <div className="fixed inset-0 bg-background/60 backdrop-blur-md flex items-center justify-center p-4 z-[100]">
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-card rounded-[2.5rem] shadow-2xl w-full max-w-md max-h-[90vh] overflow-hidden flex flex-col border border-border"
          >
            <div className="p-8 border-b border-border flex justify-between items-center bg-foreground/[0.02]">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-primary/10 rounded-2xl flex items-center justify-center text-primary shadow-2xl border border-primary/20">
                  <Terminal className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-2xl font-black text-foreground uppercase tracking-tight">New Group</h2>
                  <p className="text-[10px] font-black text-foreground/20 uppercase tracking-widest">Organize your students</p>
                </div>
              </div>
              <button
                onClick={() => setModalType(null)}
                className="p-3 hover:bg-foreground/5 rounded-2xl transition-all text-foreground/20 hover:text-foreground"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <form onSubmit={(e) => handleCreateBatch(e, selectedClassroomId)} className="p-8 space-y-8">
              <div className="space-y-3">
                <label className="text-[10px] font-black text-foreground/20 uppercase tracking-[0.2em] ml-1">Group Name</label>
                <input
                  name="name"
                  type="text"
                  placeholder="e.g. Section A or Morning Batch"
                  required
                  className="w-full px-8 py-5 bg-background/40 border-2 border-border focus:border-primary focus:bg-background/60 rounded-2xl transition-all font-black text-lg placeholder:text-foreground/5 outline-none text-foreground"
                />
              </div>
              <div className="flex gap-4 pt-6 mt-4 border-t-2 border-border/10">
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  type="submit"
                  disabled={isCreatingBatch}
                  className="flex-1 bg-primary text-white py-5 rounded-[1.75rem] font-black uppercase text-xs tracking-[0.3em] hover:bg-primary/90 transition-all shadow-xl shadow-primary/20 flex items-center justify-center gap-4 disabled:opacity-50"
                >
                  {isCreatingBatch ? <Loader className="w-5 h-5 animate-spin" /> : <Terminal className="w-5 h-5" />}
                  {isCreatingBatch ? 'Creating...' : 'Create Group'}
                </motion.button>
              </div>
            </form>
          </motion.div>
        </div>,
        document.body
      )}

      {/* Delete Confirmation Modal */}
      {showDeleteConfirm && deletingClassroomId !== null && (
        <div className="fixed inset-0 bg-background/60 backdrop-blur-md flex items-center justify-center p-4 z-[110]">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-card rounded-[2.5rem] shadow-2xl w-full max-w-sm overflow-hidden flex flex-col border border-border"
          >
            <div className="p-10 text-center border-b border-border bg-foreground/[0.02]">
              <div className="w-20 h-20 bg-red-500/10 rounded-[2rem] flex items-center justify-center text-red-500 mx-auto mb-6 shadow-2xl border border-red-500/20">
                <AlertTriangle className="w-8 h-8" />
              </div>
              <h2 className="text-2xl font-black text-foreground uppercase tracking-tight mb-2">Delete Classroom</h2>
              <p className="text-[9px] font-black text-red-500/60 uppercase tracking-[0.2em] px-4">This action cannot be undone</p>
            </div>

            <div className="p-10 bg-background/40">
              <p className="text-sm font-medium text-foreground/40 text-center leading-relaxed">
                Deleting this classroom will remove all <span className="text-foreground font-black">groups</span>, <span className="text-foreground font-black">assignments</span>, and <span className="text-foreground font-black">student records</span>.
              </p>
            </div>

            <div className="p-10 pt-0 bg-background/40 flex flex-col gap-4">
              <button
                onClick={confirmDeleteClassroom}
                disabled={isDeletingClassroom}
                className="w-full bg-red-600 text-white py-5 rounded-2xl font-black uppercase text-xs tracking-[0.3em] hover:bg-red-700 transition-all shadow-2xl shadow-red-500/20 flex items-center justify-center gap-3 disabled:opacity-50 active:scale-95"
              >
                {isDeletingClassroom ? <Loader className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                {isDeletingClassroom ? 'Deleting...' : 'Delete Classroom'}
              </button>
              <button
                onClick={cancelDelete}
                disabled={isDeletingClassroom}
                className="w-full py-4 text-foreground/20 font-black uppercase text-[10px] tracking-widest hover:text-foreground transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          </motion.div>
        </div>
      )}

    </div>
  );
};

const StudentDashboard: React.FC<{
  data: StudentDashboardData;
  user: User;
  setModalType: (type: 'join' | null) => void;
}> = ({ data, user, setModalType }) => {
  const { classroomId } = useParams();
  const navigate = useNavigate();
  const { enrolled_classes, stats } = data;
  const [activeClassroom, setActiveClassroom] = useState<any>(null);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [isLoadingAssignments, setIsLoadingAssignments] = useState(false);
  const [currentTime, setCurrentTime] = useState(() => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
  const [studentContests, setStudentContests] = useState<any[]>([]);

  useEffect(() => {
    // Fetch contests across all enrolled classrooms + open contests
    const fetchAll = async () => {
      const seenIds = new Set<number>();
      const allContests: any[] = [];
      for (const cls of enrolled_classes) {
        try {
          const res = await apiRequest(API_ENDPOINTS.CONTESTS.GET_BY_CLASSROOM(cls.id));
          for (const c of (res.contests || [])) {
            if (!seenIds.has(c.id)) { seenIds.add(c.id); allContests.push(c); }
          }
        } catch { /* ignore */ }
      }
      try {
        const res = await apiRequest(API_ENDPOINTS.CONTESTS.GET_OPEN);
        for (const c of (res.contests || [])) {
          if (!seenIds.has(c.id)) { seenIds.add(c.id); allContests.push(c); }
        }
      } catch { /* ignore */ }
      setStudentContests(allContests);
    };
    fetchAll();
  }, [enrolled_classes.map(c => c.id).join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const tick = () => setCurrentTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    const timerId = setInterval(tick, 1000);
    return () => clearInterval(timerId);
  }, []);

  useEffect(() => {
    if (classroomId) {
      const classroom = enrolled_classes.find(c => c.id.toString() === classroomId);
      if (classroom) {
        setActiveClassroom(classroom);
        fetchClassroomAssignments(classroom.id);
      } else {
        toast.error('Classroom not found');
        navigate('/dashboard');
      }
    } else {
      setActiveClassroom(null);
    }
  }, [classroomId, enrolled_classes, navigate]);

  const fetchClassroomAssignments = async (id: number) => {
    setIsLoadingAssignments(true);
    try {
      const res = await apiRequest(API_ENDPOINTS.ASSIGNMENTS.GET_BY_CLASSROOM(id));
      setAssignments(res.assignments);
    } catch (error) {
      toast.error('Failed to load assignments');
    } finally {
      setIsLoadingAssignments(false);
    }
  };

  const handleEnterClassroom = (classroom: any) => {
    navigate(`/dashboard/classroom/${classroom.id}`);
  };

  useEffect(() => {
    if (!activeClassroom) return;
    const socket = socketService.getSocket();
    if (!socket) return;
    const cid = activeClassroom.id;
    const handlers: Record<string, (d: any) => void> = {
      assignment_created: d => { if (d.classroom_id === cid) { fetchClassroomAssignments(cid); toast.success('New challenge available!', { icon: '📝' }); } },
      assignment_updated: d => { if (d.classroom_id === cid) fetchClassroomAssignments(cid); },
      assignment_deleted: d => { if (d.classroom_id === cid) setAssignments(p => p.filter(a => a.id !== d.assignment_id)); },
      classroom_updated: d => { if (d.classroom?.id === cid) setActiveClassroom((p: any) => ({ ...p, ...d.classroom })); },
      classroom_deleted: d => { if (d.classroom_id === cid) { toast.error('Classroom decommissioned.'); navigate('/dashboard'); } },
    };
    Object.entries(handlers).forEach(([ev, fn]) => socket.on(ev, fn));
    return () => { Object.entries(handlers).forEach(([ev, fn]) => socket.off(ev, fn)); };
  }, [activeClassroom]);

  if (classroomId && activeClassroom) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="space-y-12"
      >
        {/* Breadcrumbs */}
        <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.2em] text-foreground/30 px-2">
          <Link to="/dashboard" className="hover:text-primary transition-colors flex items-center gap-1.5">
            <LayoutDashboard className="w-3.5 h-3.5" />
            Dashboard
          </Link>
          <ChevronRight className="w-3 h-3" />
          <span className="text-foreground/60">{activeClassroom.name}</span>
        </div>

        {/* Classroom Hero */}
        <div className="relative p-12 rounded-[2.5rem] overflow-hidden border border-border bg-gradient-to-br from-primary/10 via-background to-background group shadow-2xl">
          <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-primary/[0.05] rounded-full blur-[120px] -translate-y-1/2 translate-x-1/2 group-hover:scale-110 transition-transform duration-1000" />

          <div className="relative z-10 flex flex-col md:flex-row justify-between items-start md:items-center gap-10">
            <div className="flex items-center gap-6">
              <motion.button
                whileHover={{ x: -8, backgroundColor: 'rgba(var(--foreground), 0.05)' }}
                whileTap={{ scale: 0.95 }}
                onClick={() => navigate('/dashboard')}
                className="w-12 h-12 rounded-xl bg-foreground/[0.03] border border-border flex items-center justify-center text-foreground transition-all shadow-xl"
              >
                <ChevronLeft className="w-6 h-6" />
              </motion.button>
              <div>
                <div className="flex items-center gap-3 mb-2">
                  <div className="w-1.5 h-1.5 bg-primary/40 rounded-full" />
                  <span className="text-[10px] font-bold text-foreground/30 uppercase tracking-[0.3em]">Active Classroom</span>
                </div>
                <h1 className="text-4xl lg:text-5xl font-bold tracking-tighter uppercase text-foreground leading-none">{activeClassroom.name}</h1>
                <div className="flex items-center gap-4 mt-4">
                  <div className="px-3 py-1 rounded-lg bg-primary/10 border border-primary/20 text-[9px] font-bold text-primary uppercase tracking-widest">
                    {activeClassroom.batch_name || 'General Batch'}
                  </div>
                  <div className="flex items-center gap-2 text-[10px] font-bold text-foreground/30 uppercase tracking-widest">
                    <Users className="w-3.5 h-3.5" />
                    {activeClassroom.teacher_name}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-4">
              <div className="px-6 py-4 rounded-2xl bg-foreground/[0.03] border border-border text-center backdrop-blur-xl group/stat transition-all">
                <div className="text-2xl font-bold text-foreground group-hover:text-primary transition-colors tracking-tighter">{assignments.filter(a => { const hu = (a.extra_attempts ?? 0) > 0; return !a.is_completed && !(!hu && !!a.is_time_expired); }).length}</div>
                <div className="text-[8px] font-bold text-foreground/20 uppercase tracking-widest mt-1">Pending</div>
              </div>
              <div className="px-6 py-4 rounded-2xl bg-foreground/[0.03] border border-border text-center backdrop-blur-xl">
                <div className="text-2xl font-bold text-foreground tracking-tighter">{assignments.length}</div>
                <div className="text-[8px] font-bold text-foreground/20 uppercase tracking-widest mt-1">Total Assignments</div>
              </div>
            </div>
          </div>
        </div>

        {/* Assignments List */}
        <div className="space-y-8">
          <div className="flex items-center justify-between px-6">
            <div className="flex items-center gap-4">
              <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
                <ListTodo className="w-5 h-5" />
              </div>
              <h2 className="text-2xl font-black uppercase tracking-tight text-foreground">Available Assignments</h2>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6">
            <AnimatePresence mode="popLayout">
              {isLoadingAssignments ? (
                Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="h-40 bg-foreground/[0.02] border border-border rounded-[2rem] animate-pulse" />
                ))
              ) : assignments.length === 0 ? (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="p-32 text-center bg-foreground/[0.01] border border-dashed border-border rounded-[3rem] backdrop-blur-3xl"
                >
                  <Sparkles className="w-12 h-12 text-foreground/5 mx-auto mb-8 animate-pulse" />
                  <div className="text-2xl font-black text-foreground/20 uppercase tracking-tighter">No active assignments</div>
                  <p className="text-foreground/10 text-sm mt-2 font-medium">All caught up! Check back later for new releases from your teacher.</p>
                </motion.div>
              ) : (
                assignments.map((assignment, idx) => {
                  const hasUnlock = (assignment.extra_attempts ?? 0) > 0;
                  const isExpired = !hasUnlock && !!assignment.is_time_expired;
                  const isDone = assignment.is_completed || isExpired;
                  // Keep localStorage in sync with authoritative server data
                  if (isExpired) {
                    localStorage.setItem(`assignment_expired_${assignment.id}`, 'true');
                  } else {
                    localStorage.removeItem(`assignment_expired_${assignment.id}`);
                  }
                  return (
                    <motion.div
                      key={assignment.id}
                      initial={{ opacity: 0, x: -30 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: idx * 0.08 }}
                      whileHover={{ scale: 1.01, backgroundColor: 'rgba(var(--foreground), 0.03)' }}
                      className={`group p-8 rounded-[2rem] border transition-all duration-500 overflow-hidden relative flex flex-col md:flex-row md:items-center justify-between gap-8 ${isExpired ? 'border-red-500/20 opacity-50 bg-red-500/[0.01]' : 'border-border bg-foreground/[0.02] shadow-2xl hover:shadow-primary/5'
                        }`}
                    >
                      <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity" />

                      <div className="flex items-center gap-8 relative z-10">
                        <div className={`w-16 h-16 rounded-2xl flex items-center justify-center transition-all duration-500 shadow-2xl ${isExpired ? 'bg-red-500/10 text-red-500' : 'bg-primary/10 text-primary group-hover:bg-primary group-hover:text-white group-hover:rotate-6'
                          }`}>
                          <Terminal className="w-7 h-7" />
                        </div>
                        <div>
                          <h3 className="text-2xl font-black uppercase tracking-tight text-foreground mb-2 group-hover:text-primary transition-colors">{assignment.title}</h3>
                          <div className="flex flex-wrap items-center gap-6">
                            <div className="flex items-center gap-3 px-3 py-1.5 rounded-xl bg-foreground/5 border border-border text-[10px] font-black text-foreground/40 uppercase tracking-widest transition-colors">
                              <Code2 className="w-3.5 h-3.5 text-primary" />
                              {assignment.language}
                            </div>
                            <div className="flex items-center gap-6 text-[10px] font-black uppercase tracking-[0.2em] text-foreground/20">
                              <span className="flex items-center gap-2">
                                <div className="w-1.5 h-1.5 rounded-full bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.5)]" />
                                {assignment.test_case_count} Test Cases
                              </span>
                              {isDone && (
                                <span className="flex items-center gap-2 text-emerald-400">
                                  <motion.div
                                    initial={{ scale: 0 }}
                                    animate={{ scale: 1 }}
                                    className="w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.5)]"
                                  />
                                  Completed
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-6 relative z-10">
                        {isExpired ? (
                          <div className="px-6 py-3 rounded-xl bg-red-500/10 border border-red-500/20 text-[10px] font-black text-red-500 uppercase tracking-[0.3em] flex items-center gap-3">
                            <Clock className="w-4 h-4" /> Locked
                          </div>
                        ) : assignment.is_completed ? (
                          <motion.button
                            whileHover={{ scale: 1.05, x: 5 }}
                            whileTap={{ scale: 0.95 }}
                            onClick={() => navigate(`/solve/${assignment.id}`)}
                            className="px-10 py-4 bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 rounded-2xl font-black uppercase text-[11px] tracking-[0.3em] transition-all flex items-center gap-3 group/btn hover:bg-emerald-500/20 active:scale-95"
                          >
                            <CheckCircle2 className="w-4 h-4" /> Completed
                          </motion.button>
                        ) : (
                          <motion.button
                            whileHover={{ scale: 1.05, x: 5 }}
                            whileTap={{ scale: 0.95 }}
                            onClick={() => navigate(`/solve/${assignment.id}`)}
                            className="px-10 py-4 bg-foreground text-background rounded-2xl font-black uppercase text-[11px] tracking-[0.3em] shadow-[0_10px_30px_rgba(var(--foreground), 0.1)] transition-all flex items-center gap-3 group/btn hover:bg-foreground active:scale-95"
                          >
                            Start Assignment <Rocket className="w-4 h-4 group-hover/btn:translate-x-1 group-hover/btn:-translate-y-1 transition-transform" />
                          </motion.button>
                        )}
                      </div>
                    </motion.div>
                  )
                })
              )}
            </AnimatePresence>
          </div>
        </div>
      </motion.div>
    );
  }


  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="space-y-12 pb-20"
    >
      {/* Welcome Banner - Big Bento Header */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        <div className="lg:col-span-3 relative p-12 rounded-[2.5rem] overflow-hidden border border-border bg-gradient-to-br from-primary/20 via-background to-background group transition-all duration-700 shadow-2xl">
          <div className="absolute top-0 right-0 w-[600px] h-[600px] bg-primary/[0.08] rounded-full blur-[120px] -translate-y-1/2 translate-x-1/2 group-hover:scale-125 transition-transform duration-1000" />
          <div className="relative z-10">
            <div className="flex items-center gap-3 mb-8">
              <div className="px-3 py-1 rounded-full bg-primary/10 border border-primary/20 flex items-center gap-2">
                <div className="w-1.5 h-1.5 bg-primary rounded-full animate-pulse" />
                <span className="text-[10px] font-bold text-primary uppercase tracking-[0.2em]">System Status: Online</span>
              </div>
            </div>
            <h1 className="text-5xl lg:text-7xl font-bold tracking-tighter mb-6 leading-[0.9] text-foreground">
              Welcome back, <br />
              <span className="text-gradient-primary">
                {user.full_name.split(' ')[0]}
              </span>
            </h1>
            <p className="text-foreground/40 font-medium max-w-sm text-sm tracking-wide leading-relaxed">
              You are enrolled in <span className="text-primary font-bold">{enrolled_classes.length}</span> active classrooms.
              Track your progress below.
            </p>
          </div>
        </div>

        <div className="relative p-8 rounded-[2.5rem] overflow-hidden border border-border bg-card/30 flex flex-col justify-between group backdrop-blur-3xl hover:bg-card/50 transition-all duration-500 shadow-2xl">
          {/* Subtle background glow */}
          <div className="absolute top-0 right-0 w-40 h-40 bg-primary/5 blur-[60px] rounded-full pointer-events-none group-hover:bg-primary/10 transition-colors duration-700" />

          {/* Top Row: icon + live clock */}
          <div className="flex justify-between items-center mb-6">
            <motion.div
              animate={{ rotate: [0, 8, -4, 0] }}
              transition={{ duration: 3, repeat: Infinity, repeatDelay: 5 }}
              className="w-11 h-11 bg-primary/15 rounded-2xl flex items-center justify-center border border-primary/25 shadow-lg shadow-primary/10"
            >
              <Calendar className="w-5 h-5 text-primary" />
            </motion.div>
            <div className="text-right">
              <div className="text-[10px] font-black text-foreground/20 uppercase tracking-[0.25em]">local time</div>
              <div className="text-sm font-black text-foreground/60 tabular-nums leading-tight">
                {currentTime}
              </div>
            </div>
          </div>

          {/* Day + Date hero */}
          <div className="mb-6">
            <div className="text-4xl font-black tracking-tighter leading-none text-foreground">
              {new Date().toLocaleDateString('en-US', { weekday: 'long' })}
            </div>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-[13px] font-black text-primary uppercase tracking-[0.2em]">
                {new Date().toLocaleDateString('en-US', { month: 'short' })}
              </span>
              <span className="text-3xl font-black text-foreground/30 leading-none">
                {new Date().getDate()}
              </span>
              <span className="text-[11px] font-bold text-foreground/20">
                {new Date().getFullYear()}
              </span>
            </div>
          </div>

          {/* Mini 7-day strip */}
          <div className="flex gap-1">
            {Array.from({ length: 7 }, (_, i) => {
              const d = new Date();
              const dayOfWeek = d.getDay();
              const diff = i - (dayOfWeek === 0 ? 6 : dayOfWeek - 1);
              const day = new Date(d.getFullYear(), d.getMonth(), d.getDate() + diff);
              const isToday = day.toDateString() === d.toDateString();
              return (
                <div key={i} className={`flex-1 flex flex-col items-center gap-1 py-2 rounded-xl transition-all ${isToday ? 'bg-primary text-white shadow-lg shadow-primary/30' : 'bg-foreground/[0.03] text-foreground/30 hover:bg-foreground/[0.06]'}`}>
                  <span className={`text-[8px] font-black uppercase tracking-wider ${isToday ? 'text-white/70' : 'text-foreground/20'}`}>
                    {day.toLocaleDateString('en-US', { weekday: 'narrow' })}
                  </span>
                  <span className={`text-[12px] font-black leading-none ${isToday ? 'text-white' : ''}`}>
                    {day.getDate()}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Stats Grid - Platform Overview */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {[
          { label: 'Enrolled Classrooms', value: stats.enrolled_classes, icon: BookOpen, color: 'text-primary', bg: 'bg-primary/10', border: 'border-primary/20' },
          { label: 'Assignments Completed', value: stats.completed_assignments, icon: CheckCircle2, color: 'text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-emerald-500/20' },
          { label: 'Overall Progress', value: `${stats.average_progress}%`, icon: Zap, color: 'text-amber-400', bg: 'bg-amber-500/10', border: 'border-amber-500/20' },
        ].map((stat, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.1 }}
            whileHover={{ y: -8, backgroundColor: 'rgba(var(--foreground), 0.05)', borderColor: 'transparent' }}
            className={`p-8 rounded-[2.5rem] bg-card/20 backdrop-blur-3xl border-2 border-white/15 transition-all group overflow-hidden relative shadow-[0_20px_50px_-20px_rgba(0,0,0,0.15)] hover:shadow-[0_40px_80px_-25px_rgba(0,0,0,0.3)]`}
          >
            <div className={`w-10 h-10 ${stat.bg} rounded-xl flex items-center justify-center ${stat.color} mb-6 border border-border group-hover:scale-110 transition-transform`}>
              <stat.icon className="w-5 h-5" />
            </div>
            <div className="text-3xl font-bold tracking-tight text-foreground mb-1">{stat.value}</div>
            <div className="text-[10px] font-bold text-foreground/30 uppercase tracking-[0.2em]">{stat.label}</div>
          </motion.div>
        ))}
      </div>

      {/* Classrooms Grid */}
      <div className="space-y-8">
        <div className="flex items-center justify-between px-4">
          <div className="flex items-center gap-4">
            <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
              <Terminal className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-foreground">My Classrooms</h2>
              <p className="text-[10px] font-bold text-foreground/20 uppercase tracking-[0.2em]">{enrolled_classes.length} Classrooms</p>
            </div>
          </div>
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => setModalType('join')}
            className="flex items-center gap-2 px-6 py-3 rounded-xl border border-border hover:bg-foreground/5 transition-all text-[10px] font-bold uppercase tracking-[0.2em] text-foreground"
          >
            <Plus className="w-4 h-4 text-primary" /> Join New Class
          </motion.button>
        </div>

        {enrolled_classes.length === 0 ? (
          <div className="p-32 text-center rounded-[3rem] border border-dashed border-border bg-foreground/[0.01] backdrop-blur-3xl relative overflow-hidden group shadow-2xl">
            <Bot className="w-12 h-12 text-foreground/5 mx-auto mb-8 animate-pulse" />
            <h2 className="text-3xl font-bold text-foreground/40 tracking-tight mb-4">No Active Classrooms</h2>
            <p className="text-foreground/20 text-sm font-medium mb-10 max-w-sm mx-auto">Join your first classroom to begin your learning journey.</p>
            <button
              onClick={() => setModalType('join')}
              className="px-10 py-4 bg-primary text-white rounded-xl font-bold uppercase text-xs tracking-widest shadow-xl shadow-primary/20 hover:bg-primary/80 transition-all"
            >
              Join Your First Class
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {enrolled_classes.map((classItem, idx) => (
              <motion.div
                key={classItem.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.1 }}
                whileHover={{ y: -10, backgroundColor: 'rgba(var(--foreground), 0.04)' }}
                className="group relative p-10 rounded-[3rem] bg-card/30 backdrop-blur-3xl border-2 border-white/15 transition-all duration-700 overflow-hidden cursor-pointer shadow-[0_30px_60px_-25px_rgba(0,0,0,0.2)] hover:shadow-[0_50px_100px_-30px_rgba(0,0,0,0.4)]"
                onClick={() => handleEnterClassroom(classItem)}
              >
                <div className="absolute top-0 right-0 w-64 h-64 bg-primary/[0.02] rounded-full blur-[80px] -translate-y-1/2 translate-x-1/2 group-hover:bg-primary/[0.05] transition-colors" />

                <div className="relative z-10 space-y-8">
                  <div className="flex justify-between items-start">
                    <div className="flex items-center gap-5">
                      <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-primary to-blue-600 flex items-center justify-center shadow-lg group-hover:rotate-6 transition-transform duration-500">
                        <Zap className="w-5 h-5 text-white" />
                      </div>
                      <div>
                        <h3 className="text-xl font-bold text-foreground group-hover:text-primary transition-colors uppercase tracking-tight">{classItem.name}</h3>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-[10px] font-bold text-foreground/30 uppercase tracking-widest">{classItem.teacher_name}</span>
                          <span className="w-1 h-1 bg-foreground/10 rounded-full" />
                          <span className="text-[10px] font-bold text-primary/60 uppercase tracking-widest">Class #{classItem.id}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div className="flex justify-between items-end">
                      <div className="text-[9px] font-bold uppercase tracking-[0.2em] text-foreground/20">Learning Progress</div>
                      <div className="text-lg font-bold text-foreground tracking-tighter">{classItem.progress || 0}%</div>
                    </div>
                    <div className="h-1.5 w-full bg-foreground/5 rounded-full overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${classItem.progress || 0}%` }}
                        className="h-full bg-primary shadow-[0_0_10px_rgba(var(--primary), 0.5)]"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between">
                    <div className="flex gap-4">
                      <div className="px-3 py-1.5 rounded-lg bg-background/40 border border-border flex items-center gap-2">
                        <FileText className="w-3 h-3 text-foreground/40" />
                        <span className="text-[10px] font-bold text-foreground/60">{classItem.pending_assignments} Assignments</span>
                      </div>
                    </div>
                    <div className="text-primary group-hover:translate-x-1 transition-transform">
                      <ChevronRight className="w-5 h-5" />
                    </div>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </div>

      {/* Student Contests Section */}
      {studentContests.length > 0 && (
        <div className="space-y-6">
          <div className="flex items-center gap-4 px-4">
            <div className="w-10 h-10 rounded-xl bg-orange-500/10 border border-orange-500/20 flex items-center justify-center text-orange-400">
              <Trophy className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-foreground">My Contests</h2>
              <p className="text-[10px] font-bold text-foreground/20 uppercase tracking-[0.2em]">{studentContests.length} Contest{studentContests.length !== 1 ? 's' : ''}</p>
            </div>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {studentContests.map((contest: any, idx: number) => {
              const statusColor = contest.status === 'running' ? 'text-green-400 bg-green-500/10 border-green-500/20' :
                contest.status === 'upcoming' ? 'text-yellow-400 bg-yellow-500/10 border-yellow-500/20' :
                  'text-foreground/40 bg-foreground/5 border-border';
              return (
                <motion.div
                  key={contest.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.07 }}
                  whileHover={{ y: -6 }}
                  className="group relative p-7 rounded-[2rem] bg-card/30 backdrop-blur-3xl border-2 border-white/15 transition-all duration-500 overflow-hidden cursor-pointer shadow-xl hover:shadow-orange-500/5 hover:border-orange-500/20"
                  onClick={() => navigate(`/contest/${contest.id}`)}
                >
                  <div className="flex items-start justify-between mb-3">
                    <h3 className="font-black text-xl text-foreground group-hover:text-orange-400 transition-colors truncate mr-2">{contest.title}</h3>
                    <span className={`shrink-0 px-2 py-1 rounded-lg text-[10px] font-black uppercase tracking-wide border ${statusColor}`}>
                      {contest.status === 'running' ? '● LIVE' : contest.status}
                    </span>
                  </div>
                  <div className="flex items-center gap-4 text-xs text-foreground/40 mb-4">
                    <span>{contest.problem_count} problem{contest.problem_count !== 1 ? 's' : ''}</span>
                    <span>·</span>
                    <span>{new Date(contest.start_time).toLocaleString()}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-foreground/30">Ends {new Date(contest.end_time).toLocaleString()}</span>
                    <button className={`px-5 py-2 rounded-xl font-black uppercase text-[10px] tracking-widest transition-all ${contest.status === 'ended' ? 'bg-foreground/5 text-foreground/30' : 'bg-orange-500/10 text-orange-400 border border-orange-500/20 hover:bg-orange-500/20'}`}>
                      {contest.status === 'ended' ? 'View Results' : contest.status === 'upcoming' ? 'View Details' : 'Enter Contest'}
                    </button>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      )}
    </motion.div>
  );
};

const TeacherDashboard: React.FC<{
  data: TeacherDashboardData;
  user: User;
  refetch: () => void;
  modalType: 'classroom' | 'batch' | 'join' | null;
  setModalType: (type: 'classroom' | 'batch' | 'join' | null) => void;
  selectedClassroomId: number | null;
  setSelectedClassroomId: (id: number | null) => void;
  isCreatingClassroom: boolean;
  isCreatingBatch: boolean;
  handleDeleteClassroom: (id: number) => void;
  isDeletingClassroom: boolean;
}> = ({
  data,
  user,
  modalType,
  setModalType,
  selectedClassroomId,
  setSelectedClassroomId,
  isCreatingClassroom,
  isCreatingBatch,
  handleDeleteClassroom,
  isDeletingClassroom
}) => {
    const { classroomId } = useParams();
    const navigate = useNavigate();
    const { classrooms, stats } = data;
    const [activeClassroom, setActiveClassroom] = useState<any>(null);
    const [batches, setBatches] = useState<Batch[]>([]);
    const [isFetchingBatches, setIsFetchingBatches] = useState(false);
    const [consoleTab, setConsoleTab] = useState<'batches' | 'tasks' | 'contests'>('batches');
    const [assignments, setAssignments] = useState<any[]>([]);
    const [isFetchingAssignments, setIsFetchingAssignments] = useState(false);
    const [isCreatingAssignment, setIsCreatingAssignment] = useState(false);
    const [contests, setContests] = useState<any[]>([]);
    const [isFetchingContests, setIsFetchingContests] = useState(false);
    const [allContests, setAllContests] = useState<any[]>([]);
    const [isFetchingAllContests, setIsFetchingAllContests] = useState(false);
    const [showCreateContestModal, setShowCreateContestModal] = useState(false);
    const [isCreatingContest, setIsCreatingContest] = useState(false);
    const [contestModalClassroomId, setContestModalClassroomId] = useState<number | null>(null);
    const [contestModalAssignments, setContestModalAssignments] = useState<any[]>([]);
    const [contestModalBatches, setContestModalBatches] = useState<any[]>([]);
    const [isFetchingContestModalData, setIsFetchingContestModalData] = useState(false);
    const [newContest, setNewContest] = useState({
      title: '', description: '', start_time: '', end_time: '',
      visibility: 'classroom', batch_ids: [] as number[],
      problem_assignments: [] as { assignment_id: number; points?: number }[],
    });
    const [currentTime, setCurrentTime] = useState(() => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));

    useEffect(() => {
      const tick = () => setCurrentTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
      const timerId = setInterval(tick, 1000);
      return () => clearInterval(timerId);
    }, []);

    const quickActions = [
      {
        title: 'New Classroom',
        description: 'Set up a new classroom for your students.',
        icon: BookOpen,
        action: () => setModalType('classroom'),
        color: 'bg-indigo-500'
      },
      {
        title: 'Manage Groups',
        description: 'Organize students into groups.',
        icon: Users,
        action: () => { if (activeClassroom) { setSelectedClassroomId(activeClassroom.id); setModalType('batch'); } else toast.error('Please select a classroom first.'); },
        color: 'bg-emerald-500'
      },
      {
        title: 'Assign Task',
        description: 'Create and assign new tasks.',
        icon: Rocket,
        action: () => { if (activeClassroom) setShowTaskModal(true); else toast.error('Please select a classroom first.'); },
        color: 'bg-violet-600'
      },
      {
        title: 'Analytics',
        description: 'View student performance and engagement insights.',
        icon: Trophy,
        action: () => toast.success('Analytics module coming soon.'),
        color: 'bg-amber-500'
      }
    ];
    const [showTaskModal, setShowTaskModal] = useState(false);
    const [taskStep, setTaskStep] = useState(1);
    const [newTask, setNewTask] = useState({
      title: '',
      description: '',
      language: ['python'] as string[],
      batch_ids: [] as number[],
      duration_minutes: null as number | null,
      max_attempts: null as number | null,
      memory_limit: 256,
      test_cases: [{ input: '', expected_output: '', is_sample: true, points: 10 }]
    });

    const [assignmentToDelete, setAssignmentToDelete] = useState<number | null>(null);
    const [showDeleteAssignmentModal, setShowDeleteAssignmentModal] = useState(false);
    const [isDeletingAssignment, setIsDeletingAssignment] = useState(false);

    const [editingAssignment, setEditingAssignment] = useState<any>(null);
    const [showEditAssignmentModal, setShowEditAssignmentModal] = useState(false);
    const [isUpdatingAssignment, setIsUpdatingAssignment] = useState(false);
    const [editTaskStep, setEditTaskStep] = useState(1);

    const [showAiPanel, setShowAiPanel] = useState(false);
    const [aiPrompt, setAiPrompt] = useState('');
    const [aiContext, setAiContext] = useState('');
    const [isGeneratingAi, setIsGeneratingAi] = useState(false);

    // Unlock modal state
    const [unlockAssignment, setUnlockAssignment] = useState<any>(null);
    const [lockedStudents, setLockedStudents] = useState<any[]>([]);
    const [isLoadingLocked, setIsLoadingLocked] = useState(false);
    const [unlockingStudentId, setUnlockingStudentId] = useState<number | null>(null);

    // Submission stats modal state
    const [statsAssignment, setStatsAssignment] = useState<any>(null);
    const [submissionStats, setSubmissionStats] = useState<any>(null);
    const [isLoadingStats, setIsLoadingStats] = useState(false);
    const [statsUnlockingStudentId, setStatsUnlockingStudentId] = useState<number | null>(null);

    // Code replay viewer state
    const [replayViewer, setReplayViewer] = useState<{ replayLog: any; language: string; studentName: string } | null>(null);
    const [replayLoadingStudentId, setReplayLoadingStudentId] = useState<number | null>(null);

    useEffect(() => {
      if (classroomId) {
        const classroom = classrooms.find(c => c.id.toString() === classroomId);
        if (classroom) {
          setActiveClassroom(classroom);
        } else {
          toast.error('Classroom not found');
          navigate('/dashboard');
        }
      } else {
        setActiveClassroom(null);
      }
    }, [classroomId, classrooms, navigate]);

    const fetchBatches = async (id: number) => {
      setIsFetchingBatches(true);
      try {
        const response = await apiRequest(API_ENDPOINTS.BATCHES.GET_ALL(id));
        setBatches(response.batches);
      } catch (error: any) {
        toast.error('Failed to load batches');
      } finally {
        setIsFetchingBatches(false);
      }
    };

    const fetchAssignments = async (id: number) => {
      setIsFetchingAssignments(true);
      try {
        const res = await apiRequest(API_ENDPOINTS.ASSIGNMENTS.GET_BY_CLASSROOM(id));
        setAssignments(res.assignments);
      } catch (error: any) {
        toast.error('Failed to load assignments');
      } finally {
        setIsFetchingAssignments(false);
      }
    };

    const fetchContests = async (id: number) => {
      setIsFetchingContests(true);
      try {
        const res = await apiRequest(API_ENDPOINTS.CONTESTS.GET_BY_CLASSROOM(id));
        setContests(res.contests || []);
      } catch {
        // silently ignore
      } finally {
        setIsFetchingContests(false);
      }
    };

    const fetchAllContests = async () => {
      if (!classrooms.length) return;
      setIsFetchingAllContests(true);
      try {
        const results = await Promise.all(
          classrooms.map(c =>
            apiRequest(API_ENDPOINTS.CONTESTS.GET_BY_CLASSROOM(c.id)).catch(() => ({ contests: [] }))
          )
        );
        setAllContests(results.flatMap((r: any) => r.contests || []));
      } finally {
        setIsFetchingAllContests(false);
      }
    };

    const handleCreateContest = async () => {
      const effectiveClassroomId = activeClassroom?.id ?? contestModalClassroomId;
      if (!effectiveClassroomId) {
        toast.error('Please select a classroom first.');
        return;
      }
      if (!newContest.title || !newContest.start_time || !newContest.end_time) {
        toast.error('Title, start time, and end time are required.');
        return;
      }
      if (newContest.problem_assignments.length === 0) {
        toast.error('Select at least one problem.');
        return;
      }
      setIsCreatingContest(true);
      try {
        await apiRequest(API_ENDPOINTS.CONTESTS.CREATE, {
          method: 'POST',
          body: {
            ...newContest,
            classroom_id: effectiveClassroomId,
            start_time: new Date(newContest.start_time).toISOString(),
            end_time: new Date(newContest.end_time).toISOString(),
          },
        });
        toast.success('Contest created!');
        setShowCreateContestModal(false);
        setNewContest({ title: '', description: '', start_time: '', end_time: '', visibility: 'classroom', batch_ids: [], problem_assignments: [] });
        setContestModalClassroomId(null);
        if (activeClassroom) fetchContests(activeClassroom.id);
        fetchAllContests();
      } catch (err: any) {
        toast.error(err.message || 'Failed to create contest');
      } finally {
        setIsCreatingContest(false);
      }
    };

    useEffect(() => {
      if (activeClassroom) {
        fetchBatches(activeClassroom.id);
        fetchAssignments(activeClassroom.id);
        fetchContests(activeClassroom.id);
      }
    }, [activeClassroom]);

    useEffect(() => {
      fetchAllContests();
    }, [classrooms]);

    // Auto-refresh contest statuses every 60s while any contest is live/upcoming
    useEffect(() => {
      const hasActive = contests.some((c: any) => c.status !== 'ended');
      if (!hasActive) return;
      const id = setInterval(() => {
        if (activeClassroom) fetchContests(activeClassroom.id);
        fetchAllContests();
      }, 60000);
      return () => clearInterval(id);
    }, [contests, activeClassroom]);

    useEffect(() => {
      if (!contestModalClassroomId) {
        setContestModalAssignments([]);
        setContestModalBatches([]);
        return;
      }
      setIsFetchingContestModalData(true);
      Promise.all([
        apiRequest(API_ENDPOINTS.ASSIGNMENTS.GET_BY_CLASSROOM(contestModalClassroomId)).catch(() => ({ assignments: [] })),
        apiRequest(API_ENDPOINTS.BATCHES.GET_ALL(contestModalClassroomId)).catch(() => ({ batches: [] })),
      ]).then(([ar, br]: any[]) => {
        setContestModalAssignments(ar.assignments || []);
        setContestModalBatches(br.batches || []);
      }).finally(() => setIsFetchingContestModalData(false));
    }, [contestModalClassroomId]);

    useEffect(() => {
      if (!activeClassroom) return;
      const socket = socketService.getSocket();
      if (!socket) return;
      const cid = activeClassroom.id;
      const handlers: Record<string, (d: any) => void> = {
        assignment_created: d => { if (d.classroom_id === cid) fetchAssignments(cid); },
        assignment_updated: d => { if (d.classroom_id === cid) fetchAssignments(cid); },
        assignment_deleted: d => { if (d.classroom_id === cid) setAssignments(p => p.filter(a => a.id !== d.assignment_id)); },
        classroom_updated: d => { if (d.classroom?.id === cid) setActiveClassroom((p: any) => ({ ...p, ...d.classroom })); },
        classroom_deleted: d => { if (d.classroom_id === cid) { toast.error('Classroom deleted.'); navigate('/dashboard'); } },
      };
      Object.entries(handlers).forEach(([ev, fn]) => socket.on(ev, fn));
      return () => { Object.entries(handlers).forEach(([ev, fn]) => socket.off(ev, fn)); };
    }, [activeClassroom]);

    const handleOpenStatsModal = async (assignment: any) => {
      setStatsAssignment(assignment);
      setSubmissionStats(null);
      setIsLoadingStats(true);
      try {
        const res = await apiRequest(API_ENDPOINTS.ASSIGNMENTS.SUBMISSION_STATS(assignment.id));
        setSubmissionStats(res);
      } catch {
        toast.error('Failed to load submission stats');
        setStatsAssignment(null);
      } finally {
        setIsLoadingStats(false);
      }
    };

    const handleOpenUnlockModal = async (assignment: any) => {
      setUnlockAssignment(assignment);
      setLockedStudents([]);
      setIsLoadingLocked(true);
      try {
        const res = await apiRequest(API_ENDPOINTS.ASSIGNMENTS.LOCKED_STUDENTS(assignment.id));
        setLockedStudents(res.locked_students || []);
      } catch {
        toast.error('Failed to load locked students');
        setUnlockAssignment(null);
      } finally {
        setIsLoadingLocked(false);
      }
    };

    const handleUnlockStudent = async (studentId: number, studentName: string) => {
      if (!unlockAssignment) return;
      setUnlockingStudentId(studentId);
      try {
        await apiRequest(API_ENDPOINTS.ASSIGNMENTS.UNLOCK(unlockAssignment.id), {
          method: 'POST',
          body: { student_id: studentId, extra_attempts: 1 },
        });
        toast.success(`${studentName} unlocked (+1 attempt)`);
        setLockedStudents(prev => prev.filter(s => s.student_id !== studentId));
      } catch (err: any) {
        toast.error(err.message || 'Failed to unlock');
      } finally {
        setUnlockingStudentId(null);
      }
    };

    const handleStatsUnlockStudent = async (studentId: number, studentName: string) => {
      if (!statsAssignment) return;
      setStatsUnlockingStudentId(studentId);
      try {
        await apiRequest(API_ENDPOINTS.ASSIGNMENTS.UNLOCK(statsAssignment.id), {
          method: 'POST',
          body: { student_id: studentId, extra_attempts: 1 },
        });
        toast.success(`${studentName}'s timer reset`);
        setSubmissionStats((prev: any) => prev ? {
          ...prev,
          students: prev.students.map((s: any) =>
            s.student_id === studentId ? { ...s, timer_expired: false } : s
          ),
        } : prev);
      } catch (err: any) {
        toast.error(err.message || 'Failed to reset timer');
      } finally {
        setStatsUnlockingStudentId(null);
      }
    };

    const handleWatchReplay = async (studentId: number, studentName: string) => {
      if (!statsAssignment) return;
      setReplayLoadingStudentId(studentId);
      try {
        const res = await apiRequest(
          API_ENDPOINTS.SUBMISSIONS.GET_BY_ASSIGNMENT_STUDENT(statsAssignment.id, studentId)
        );
        const subs: any[] = res.submissions || [];
        // Pick latest submission that has a replay log with snapshots
        const withReplay = subs.find(s => {
          if (!s.replay_log) return false;
          try {
            const parsed = typeof s.replay_log === 'string' ? JSON.parse(s.replay_log) : s.replay_log;
            return parsed?.snapshots?.length > 0;
          } catch { return false; }
        });
        if (!withReplay) {
          toast.error('No replay data available for this student');
          return;
        }
        const parsed = typeof withReplay.replay_log === 'string'
          ? JSON.parse(withReplay.replay_log)
          : withReplay.replay_log;
        setReplayViewer({ replayLog: parsed, language: withReplay.language, studentName });
      } catch (err: any) {
        toast.error(err.message || 'Failed to load replay');
      } finally {
        setReplayLoadingStudentId(null);
      }
    };

    const handleEnterConsole = (classroom: any) => {
      navigate(`/dashboard/classroom/${classroom.id}`);
    };

    const handleCreateAssignment = async () => {
      if (!newTask.title || !newTask.description) {
        toast.error('Please enter a title and description.');
        return;
      }

      setIsCreatingAssignment(true);
      try {
        await apiRequest(API_ENDPOINTS.ASSIGNMENTS.CREATE, {
          method: 'POST',
          body: { ...newTask, classroom_id: activeClassroom.id }
        });
        toast.success('Assignment created successfully!');
        setShowTaskModal(false);
        setNewTask({
          title: '',
          description: '',
          language: ['python'],
          batch_ids: [],
          duration_minutes: null,
          max_attempts: null,
          memory_limit: 256,
          test_cases: [{ input: '', expected_output: '', is_sample: true, points: 10 }]
        });
        fetchAssignments(activeClassroom.id);
      } catch (error: any) {
        toast.error(error.message || 'Failed to create assignment.');
      } finally {
        setIsCreatingAssignment(false);
      }
    };

    const handleDeleteContest = async (contestId: number) => {
      if (!window.confirm('Delete this contest? This cannot be undone.')) return;
      try {
        await apiRequest(API_ENDPOINTS.CONTESTS.DELETE(contestId), { method: 'DELETE' });
        toast.success('Contest deleted.');
        if (activeClassroom) fetchContests(activeClassroom.id);
        fetchAllContests();
      } catch (err: any) {
        toast.error(err.message || 'Failed to delete contest');
      }
    };

    const handleDeleteAssignment = (id: number) => {
      setAssignmentToDelete(id);
      setShowDeleteAssignmentModal(true);
    };

    const confirmDeleteTask = async () => {
      if (!assignmentToDelete) return;
      setIsDeletingAssignment(true);
      try {
        await apiRequest(API_ENDPOINTS.ASSIGNMENTS.DELETE(assignmentToDelete), { method: 'DELETE' });
        toast.success('Assignment deleted.');
        fetchAssignments(activeClassroom.id);
        setShowDeleteAssignmentModal(false);
        setAssignmentToDelete(null);
      } catch (error: any) {
        toast.error('Delete failed.');
      } finally {
        setIsDeletingAssignment(false);
      }
    };

    const handleEditAssignment = async (assignment: any) => {
      try {
        const response = await apiRequest(API_ENDPOINTS.ASSIGNMENTS.GET(assignment.id));
        const fullAssignment = response.assignment;
        setEditingAssignment({
          id: fullAssignment.id,
          title: fullAssignment.title,
          description: fullAssignment.description,
          due_date: fullAssignment.due_date ? new Date(fullAssignment.due_date).toISOString().slice(0, 16) : '',
          language: fullAssignment.languages || (Array.isArray(fullAssignment.language) ? fullAssignment.language : [fullAssignment.language]),
          batch_ids: fullAssignment.batch_ids || [],
          duration_minutes: fullAssignment.duration_minutes,
          max_attempts: fullAssignment.max_attempts,
          memory_limit: fullAssignment.memory_limit ?? 256,
          test_cases: fullAssignment.test_cases || []
        });
        setEditTaskStep(1);
        setShowEditAssignmentModal(true);
      } catch (error: any) {
        toast.error('Error loading assignment.');
      }
    };

    const handleUpdateTask = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!editingAssignment) return;
      setIsUpdatingAssignment(true);
      try {
        await apiRequest(API_ENDPOINTS.ASSIGNMENTS.UPDATE(editingAssignment.id), {
          method: 'PUT',
          body: {
            title: editingAssignment.title,
            description: editingAssignment.description,
            due_date: editingAssignment.due_date || null,
            language: editingAssignment.language,
            batch_ids: editingAssignment.batch_ids,
            duration_minutes: editingAssignment.duration_minutes,
            max_attempts: editingAssignment.max_attempts,
            memory_limit: editingAssignment.memory_limit,
            test_cases: editingAssignment.test_cases
          }
        });
        toast.success('Assignment updated.');
        fetchAssignments(activeClassroom.id);
        setShowEditAssignmentModal(false);
        setEditingAssignment(null);
      } catch (error: any) {
        toast.error('Update failed.');
      } finally {
        setIsUpdatingAssignment(false);
      }
    };

    const handleTestCaseFileUpload = (e: React.ChangeEvent<HTMLInputElement>, isEditing: boolean = false) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (event) => {
        const content = event.target?.result as string;
        try {
          let newCases: any[] = [];
          try {
            const json = JSON.parse(content);
            const tests = json.tests || json.test_cases || (Array.isArray(json) ? json : null);
            if (tests && Array.isArray(tests)) {
              newCases = tests.map((t: any) => ({
                input: (t.input || t.inputData || '').toString(),
                expected_output: (t.output || t.expected_output || t.outputData || '').toString(),
                is_sample: t.is_sample ?? false,
                points: t.points ?? 10
              }));
            }
          } catch (err) {
            const sections = content.split(/--- INPUT ---\n|--- OUTPUT ---\n/);
            for (let i = 1; i < sections.length; i += 2) {
              const input = sections[i]?.trim();
              const output = sections[i + 1]?.split(/===/)[0]?.trim();
              if (input !== undefined && output !== undefined) {
                newCases.push({ input, expected_output: output, is_sample: false, points: 10 });
              }
            }
          }
          if (newCases.length > 0) {
            if (isEditing) {
              setEditingAssignment((prev: any) => ({ ...prev, test_cases: [...prev.test_cases, ...newCases].filter(c => c.input || c.expected_output) }));
            } else {
              setNewTask(prev => ({ ...prev, test_cases: [...prev.test_cases, ...newCases].filter(c => c.input || c.expected_output) }));
            }
            toast.success(`Added ${newCases.length} test cases.`);
          } else {
            toast.error("Invalid Test Case Format.");
          }
        } catch (err) {
          toast.error("Error reading file.");
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    };

    const generateWithAI = async () => {
      if (!aiPrompt.trim()) { toast.error('Please enter a prompt.'); return; }
      setIsGeneratingAi(true);
      try {
        const response = await apiRequest(`${API_BASE_URL}/api/assistant/generate-assignment`, {
          method: 'POST',
          body: { prompt: aiPrompt.trim(), context: aiContext.trim() },
        });
        if (response.error) throw new Error(response.error);
        const rawText = (response.generated || '').trim().replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```\s*$/i, '').trim();
        const generated = JSON.parse(rawText);
        if (!generated.title || !generated.description || !Array.isArray(generated.test_cases)) throw new Error('AI generation failed');

        const generatedData = {
          title: generated.title || '',
          description: generated.description || '',
          language: Array.isArray(generated.language) && generated.language.length > 0 ? generated.language.filter((l: string) => ['python', 'java', 'cpp'].includes(l)) : ['python'],
          duration_minutes: typeof generated.duration_minutes === 'number' ? generated.duration_minutes : null,
          max_attempts: typeof generated.max_attempts === 'number' ? generated.max_attempts : null,
          memory_limit: typeof generated.memory_limit === 'number' ? Math.max(32, Math.min(generated.memory_limit, 1024)) : 256,
          test_cases: generated.test_cases.map((tc: any) => ({
            input: String(tc.input ?? ''),
            expected_output: String(tc.expected_output ?? ''),
            is_sample: Boolean(tc.is_sample),
            points: typeof tc.points === 'number' ? tc.points : 10,
          })),
        };

        if (showEditAssignmentModal && editingAssignment) {
          setEditingAssignment({
            ...editingAssignment,
            ...generatedData
          });
        } else {
          setNewTask({
            ...generatedData,
            batch_ids: [],
          });
        }
        setShowAiPanel(false); setAiPrompt(''); setAiContext('');
        toast.success(`AI Generated — ${generated.test_cases.length} test cases ready.`, { icon: '✨' });
      } catch (err: any) {
        toast.error('AI connection failed.');
      } finally {
        setIsGeneratingAi(false);
      }
    };

    const contestModalPortal = showCreateContestModal && createPortal(
      <div className="fixed inset-0 bg-background/60 backdrop-blur-md flex items-center justify-center z-[100] p-4">
        <div className="bg-card rounded-[3rem] w-full max-w-xl max-h-[90vh] overflow-hidden flex flex-col shadow-2xl border-2 border-border animate-in zoom-in-95 duration-300">
          <div className="p-10 border-b border-border flex justify-between items-center bg-foreground/[0.02] relative overflow-hidden">
            <div className="absolute top-0 right-0 w-32 h-32 bg-primary/10 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2" />
            <div className="flex items-center gap-6 relative z-10">
              <div className="w-14 h-14 bg-gradient-to-br from-orange-400 to-orange-600 rounded-2xl flex items-center justify-center text-white shadow-xl shadow-orange-500/20">
                <Trophy className="w-7 h-7" />
              </div>
              <div>
                <h2 className="text-3xl font-black text-foreground uppercase tracking-tighter leading-none mb-2">New Challenge</h2>
                <p className="text-[11px] font-black text-foreground/30 uppercase tracking-[0.3em]">Set up a coding competition</p>
              </div>
            </div>
            <button onClick={() => { setShowCreateContestModal(false); setContestModalClassroomId(null); }} className="p-4 hover:bg-foreground/5 rounded-2xl transition-all text-foreground/20 hover:text-foreground border border-transparent hover:border-border relative z-10">
              <X className="w-6 h-6" />
            </button>
          </div>

          <div className="p-10 space-y-8 overflow-y-auto flex-1 custom-scrollbar">
            {/* 1. Visibility */}
            <div className="space-y-4">
              <label className="text-[11px] font-black text-foreground/40 uppercase tracking-[0.3em] flex items-center gap-2">
                <Globe className="w-4 h-4 text-orange-500" />
                Who can join?
              </label>
              <div className="flex gap-4 p-1.5 bg-foreground/[0.03] rounded-2xl border border-border">
                {(['classroom', 'batches', 'open'] as const).map(v => (
                  <button
                    key={v}
                    onClick={() => {
                      setNewContest(prev => ({ ...prev, visibility: v, batch_ids: [], problem_assignments: [] }));
                      if (v === 'open') setContestModalClassroomId(null);
                    }}
                    className={`flex-1 py-4 rounded-xl font-black text-[11px] uppercase tracking-[0.2em] transition-all relative overflow-hidden ${newContest.visibility === v ? 'bg-orange-500 text-white shadow-lg shadow-orange-500/20' : 'text-foreground/40 hover:text-foreground hover:bg-foreground/5'}`}
                  >
                    {v === 'classroom' ? 'Classroom' : v === 'batches' ? 'Groups' : 'All Students'}
                  </button>
                ))}
              </div>
            </div>

            {/* 2. Classroom selector */}
            {!activeClassroom && newContest.visibility !== 'open' && (
              <div className="space-y-4">
                <label className="text-[11px] font-black text-foreground/40 uppercase tracking-[0.3em] flex items-center gap-2">
                  <Archive className="w-4 h-4 text-orange-500" />
                  Target Classroom
                </label>
                <select
                  className="w-full px-6 py-4 bg-background border-2 border-border focus:border-orange-500 rounded-2xl transition-all font-black uppercase text-xs tracking-widest outline-none text-foreground shadow-inner"
                  value={contestModalClassroomId ?? ''}
                  onChange={e => {
                    setContestModalClassroomId(e.target.value ? Number(e.target.value) : null);
                    setNewContest(prev => ({ ...prev, batch_ids: [], problem_assignments: [] }));
                  }}
                >
                  <option value="">Select a classroom...</option>
                  {classrooms.map((c: any) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
            )}

            {/* 3. Batch selector */}
            {newContest.visibility === 'batches' && (
              <div className="space-y-4">
                <label className="text-[11px] font-black text-foreground/40 uppercase tracking-[0.3em] flex items-center gap-2">
                  <Users className="w-4 h-4 text-orange-500" />
                  Select Groups
                </label>
                {!activeClassroom && !contestModalClassroomId ? (
                  <p className="text-[12px] text-foreground/30 font-medium italic p-6 border-2 border-dashed border-border rounded-2xl bg-foreground/[0.01]">Select a classroom to view groups.</p>
                ) : (
                  <div className="grid grid-cols-2 gap-3 max-h-48 overflow-y-auto p-4 bg-foreground/[0.02] border-2 border-border rounded-2xl custom-scrollbar">
                    {(activeClassroom ? batches : contestModalBatches).map((b: any) => (
                      <label key={b.id} className={`flex items-center gap-4 cursor-pointer p-4 rounded-xl border-2 transition-all ${newContest.batch_ids.includes(b.id) ? 'bg-orange-500/10 border-orange-500 text-foreground' : 'bg-background border-transparent text-foreground/40 hover:border-border'}`}>
                        <input
                          type="checkbox"
                          checked={newContest.batch_ids.includes(b.id)}
                          onChange={e => {
                            const ids = e.target.checked
                              ? [...newContest.batch_ids, b.id]
                              : newContest.batch_ids.filter(id => id !== b.id);
                            setNewContest({ ...newContest, batch_ids: ids });
                          }}
                          className="hidden"
                        />
                        <div className={`w-5 h-5 rounded flex items-center justify-center border-2 transition-all ${newContest.batch_ids.includes(b.id) ? 'bg-orange-500 border-orange-500 text-white' : 'border-border bg-background'}`}>
                          {newContest.batch_ids.includes(b.id) && <CheckCircle2 className="w-3 h-3" />}
                        </div>
                        <span className="text-[11px] font-black uppercase tracking-widest">{b.name}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 4. Title */}
            <div className="space-y-4">
              <label className="text-[11px] font-black text-foreground/40 uppercase tracking-[0.3em] flex items-center gap-2">
                <FileText className="w-4 h-4 text-orange-500" />
                Competition Name
              </label>
              <input
                type="text"
                placeholder="e.g. Weekly Coding Challenge"
                className="w-full px-8 py-5 bg-foreground/[0.03] border-2 border-transparent focus:border-orange-500 focus:bg-background rounded-2xl transition-all font-black text-lg p-placeholder:text-foreground/20 outline-none text-foreground shadow-inner"
                value={newContest.title}
                onChange={e => setNewContest({ ...newContest, title: e.target.value })}
              />
            </div>

            {/* 5. Descriptions */}
            <div className="space-y-4">
              <label className="text-[11px] font-black text-foreground/40 uppercase tracking-[0.3em] flex items-center gap-2">
                <ListTodo className="w-4 h-4 text-orange-500" />
                Instructions
              </label>
              <textarea
                placeholder="Describe the challenge rules and goals..."
                className="w-full px-8 py-5 bg-foreground/[0.03] border-2 border-transparent focus:border-orange-500 focus:bg-background rounded-2xl transition-all font-medium placeholder:text-foreground/20 outline-none resize-none h-32 text-foreground shadow-inner leading-relaxed"
                value={newContest.description}
                onChange={e => setNewContest({ ...newContest, description: e.target.value })}
              />
            </div>

            {/* 6. Start / End Time */}
            <div className="grid grid-cols-2 gap-6">
              <div className="space-y-4">
                <label className="text-[11px] font-black text-foreground/40 uppercase tracking-[0.3em] flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-orange-500" />
                  Starts At
                  <span className="ml-auto normal-case font-normal text-foreground/25">local time</span>
                </label>
                <input
                  type="datetime-local"
                  step="60"
                  className="w-full px-6 py-4 bg-background border-2 border-border focus:border-orange-500 rounded-2xl transition-all font-black uppercase text-[10px] tracking-widest outline-none text-foreground shadow-inner"
                  value={newContest.start_time}
                  onChange={e => setNewContest({ ...newContest, start_time: e.target.value })}
                />
              </div>
              <div className="space-y-4">
                <label className="text-[11px] font-black text-foreground/40 uppercase tracking-[0.3em] flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-orange-500" />
                  Ends At
                  <span className="ml-auto normal-case font-normal text-foreground/25">local time</span>
                </label>
                <input
                  type="datetime-local"
                  step="60"
                  className="w-full px-6 py-4 bg-background border-2 border-border focus:border-orange-500 rounded-2xl transition-all font-black uppercase text-[10px] tracking-widest outline-none text-foreground shadow-inner"
                  value={newContest.end_time}
                  onChange={e => setNewContest({ ...newContest, end_time: e.target.value })}
                />
              </div>
            </div>

            {/* 7. Problems */}
            <div className="space-y-4">
              <label className="text-[11px] font-black text-foreground/40 uppercase tracking-[0.3em] flex items-center gap-2">
                <Rocket className="w-4 h-4 text-orange-500" />
                Select Assignments
              </label>
              {!activeClassroom && newContest.visibility === 'open' && (
                <select
                  className="w-full px-6 py-4 bg-background border-2 border-border focus:border-orange-500 rounded-2xl transition-all font-black uppercase text-xs tracking-widest outline-none text-foreground shadow-inner"
                  value={contestModalClassroomId ?? ''}
                  onChange={e => {
                    setContestModalClassroomId(e.target.value ? Number(e.target.value) : null);
                    setNewContest(prev => ({ ...prev, problem_assignments: [] }));
                  }}
                >
                  <option value="">Select a classroom...</option>
                  {classrooms.map((c: any) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              )}
              {!activeClassroom && !contestModalClassroomId && (
                <p className="text-[12px] text-foreground/30 font-medium italic p-6 border-2 border-dashed border-border rounded-2xl bg-foreground/[0.01]">
                  {newContest.visibility === 'open' ? 'Select a classroom to access assignments.' : 'Select a classroom to pick assignments.'}
                </p>
              )}
              {!activeClassroom && contestModalClassroomId && isFetchingContestModalData && (
                <div className="flex items-center gap-4 text-orange-500/40 text-[10px] font-black uppercase tracking-widest py-4">
                  <Loader className="w-4 h-4 animate-spin" /> Loading Assignments...
                </div>
              )}
              <div className="space-y-3 max-h-60 overflow-y-auto p-4 bg-foreground/[0.02] border-2 border-border rounded-3xl custom-scrollbar">
                {(activeClassroom ? assignments : contestModalAssignments).map((a: any) => {
                  const selected = newContest.problem_assignments.find(p => p.assignment_id === a.id);
                  return (
                    <div key={a.id} className={`flex items-center gap-4 p-5 rounded-2xl border-2 transition-all cursor-pointer ${selected ? 'border-orange-500/40 bg-orange-500/5' : 'border-transparent hover:border-border/50 hover:bg-background'}`}
                      onClick={() => {
                        if (selected) {
                          setNewContest({ ...newContest, problem_assignments: newContest.problem_assignments.filter(p => p.assignment_id !== a.id) });
                        } else {
                          setNewContest({ ...newContest, problem_assignments: [...newContest.problem_assignments, { assignment_id: a.id }] });
                        }
                      }}>
                      <div className={`w-6 h-6 rounded-lg flex items-center justify-center border-2 shrink-0 transition-all duration-500 ${selected ? 'bg-orange-500 border-orange-500 text-white rotate-12' : 'border-border bg-background'}`}>
                        {selected && <CheckCircle2 className="w-4 h-4" />}
                      </div>
                      <div className="flex-1">
                        <span className={`text-[11px] font-black uppercase tracking-widest transition-colors ${selected ? 'text-foreground' : 'text-foreground/40'}`}>{a.title}</span>
                        {selected && <p className="text-[9px] font-bold text-orange-500/40 uppercase tracking-widest mt-1">Assignment Selected</p>}
                      </div>
                      {selected && (
                        <div className="flex items-center gap-3">
                          <label className="text-[9px] font-black text-foreground/20 uppercase tracking-[0.2em]">POINTS:</label>
                          <input
                            type="number"
                            placeholder="PTS"
                            className="w-20 px-4 py-2 text-[11px] font-black uppercase rounded-xl bg-background border-2 border-orange-500/20 text-orange-500 focus:border-orange-500 outline-none text-right shadow-inner"
                            value={selected.points || ''}
                            onClick={e => e.stopPropagation()}
                            onChange={e => {
                              const pts = parseInt(e.target.value) || undefined;
                              setNewContest({
                                ...newContest,
                                problem_assignments: newContest.problem_assignments.map(p =>
                                  p.assignment_id === a.id ? { ...p, points: pts } : p
                                )
                              });
                            }}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex gap-4 pt-6 mt-4 border-t-2 border-border/10">
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={handleCreateContest}
                disabled={isCreatingContest}
                className="flex-[2] bg-orange-500 text-white py-5 rounded-[1.75rem] font-black uppercase text-xs tracking-[0.3em] hover:bg-orange-600 transition-all shadow-xl shadow-orange-500/20 flex items-center justify-center gap-4 disabled:opacity-50"
              >
                {isCreatingContest ? <Loader className="w-5 h-5 animate-spin" /> : <Trophy className="w-5 h-5" />}
                {isCreatingContest ? 'Creating...' : 'Create Challenge'}
              </motion.button>
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => { setShowCreateContestModal(false); setContestModalClassroomId(null); }}
                className="flex-1 py-5 rounded-[1.75rem] bg-foreground/[0.03] border-2 border-border text-foreground/30 font-black uppercase text-[11px] tracking-[0.2em] hover:bg-foreground/5 hover:text-foreground transition-all"
              >
                Cancel
              </motion.button>
            </div>
          </div>
        </div>
      </div>,
      document.body
    );

    if (activeClassroom) {
      return (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-12 pb-24"
        >
          {/* Breadcrumbs */}
          <div className="flex items-center gap-3 text-[11px] font-black uppercase tracking-[0.3em] text-foreground/20 px-4">
            <Link to="/dashboard" className="hover:text-primary transition-all flex items-center gap-2 group">
              <div className="w-1.5 h-1.5 rounded-full bg-foreground/10 group-hover:bg-primary transition-colors" />
              Classrooms
            </Link>
            <ChevronRight className="w-3.5 h-3.5" />
            <span className="text-foreground/50">{activeClassroom.name}</span>
          </div>

          {/* Refined Workshop Header - High-Fidelity Design */}
          <div className="relative p-12 lg:p-16 rounded-[3.5rem] overflow-hidden border-2 border-primary/5 bg-card/40 backdrop-blur-3xl group shadow-[0_40px_100px_-30px_rgba(0,0,0,0.15)] hover:shadow-primary/5 transition-all duration-700">
            <div className="absolute top-0 right-0 w-[800px] h-[800px] bg-primary/[0.04] rounded-full blur-[160px] -translate-y-1/2 translate-x-1/2 group-hover:scale-110 transition-transform duration-1000" />
            <div className="absolute bottom-0 left-0 w-80 h-80 bg-indigo-500/5 rounded-full translate-y-1/2 -translate-x-1/2 blur-[120px]" />

            <div className="relative z-10 flex flex-col xl:flex-row justify-between items-start xl:items-center gap-12">
              <div className="flex items-center gap-10">
                <motion.button
                  whileHover={{ scale: 1.1, x: -4 }}
                  whileTap={{ scale: 0.9 }}
                  onClick={() => navigate('/dashboard')}
                  className="p-5 rounded-3xl bg-foreground/[0.03] border border-border/50 text-foreground/40 hover:text-primary hover:bg-primary/5 transition-all shadow-inner backdrop-blur-md"
                >
                  <ChevronLeft className="w-6 h-6" />
                </motion.button>
                <div>
                  <div className="flex flex-wrap items-center gap-4 mb-6">
                    <div className="px-4 py-1.5 rounded-full bg-primary/10 border border-primary/20 flex items-center gap-2.5 backdrop-blur-md">
                      <div className="w-2 h-2 bg-primary rounded-full animate-pulse shadow-[0_0_10px_rgba(var(--primary-rgb),0.5)]" />
                      <span className="text-[11px] font-black text-primary uppercase tracking-[0.25em]">Classroom Active</span>
                    </div>
                    <div className="px-4 py-1.5 rounded-full bg-foreground/[0.05] border border-border/50 flex items-center gap-2.5 backdrop-blur-md">
                      <span className="text-[11px] font-black text-foreground/30 uppercase tracking-[0.25em]">CLASS ID: {activeClassroom.id.toString().padStart(6, '0')}</span>
                    </div>
                  </div>
                  <h1 className="text-5xl lg:text-7xl font-black text-foreground tracking-tighter leading-none mb-6 group-hover:text-primary transition-colors duration-500">
                    {activeClassroom.name}
                  </h1>
                  <p className="text-foreground/40 font-medium max-w-2xl text-lg leading-[1.6] tracking-tight">
                    {activeClassroom.description || 'Manage your classroom with assignments, groups, and real-time student tracking.'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-6 shrink-0">
                <motion.button
                  whileHover={{ scale: 1.05, y: -4 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => {
                    if (consoleTab === 'batches') { setSelectedClassroomId(activeClassroom.id); setModalType('batch'); }
                    else if (consoleTab === 'contests') { setShowCreateContestModal(true); }
                    else { setShowTaskModal(true); }
                  }}
                  className="flex items-center gap-4 bg-primary text-white px-10 py-6 rounded-[2rem] font-black uppercase text-[11px] tracking-[0.3em] shadow-[0_24px_48px_-12px_rgba(var(--primary-rgb),0.4)] transition-all relative overflow-hidden group/btn"
                >
                  <div className="absolute inset-0 bg-white/20 opacity-0 group-hover/btn:opacity-100 transition-opacity" />
                  <Plus className="w-5 h-5 group-hover/btn:rotate-90 transition-transform duration-700" />
                  {consoleTab === 'batches' ? 'Create Group' : consoleTab === 'contests' ? 'New Challenge' : 'New Assignment'}
                </motion.button>
              </div>
            </div>

            {/* Tab Navigation - Refined Segmented Control */}
            <div className="flex gap-12 mt-16 border-t border-white/[0.05] pt-12">
              {[
                { id: 'batches', label: 'Student Groups', icon: Users, count: batches.length },
                { id: 'tasks', label: 'Assignments', icon: Rocket, count: assignments.length },
                { id: 'contests', label: 'Challenges', icon: Trophy, count: contests.length },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setConsoleTab(tab.id as any)}
                  className={`flex items-center gap-4 pb-6 font-black text-[13px] uppercase tracking-[0.4em] transition-all relative group ${consoleTab === tab.id ? 'text-foreground' : 'text-foreground/20 hover:text-foreground/40'
                    }`}
                >
                  <tab.icon className={`w-5 h-5 transition-all duration-500 ${consoleTab === tab.id ? 'text-primary scale-125 rotate-6' : 'text-foreground/20 group-hover:scale-110'}`} />
                  {tab.label}
                  <span className={`ml-4 px-3 py-1 rounded-xl text-[10px] border-2 transition-all duration-500 ${consoleTab === tab.id ? 'bg-primary/10 border-primary/20 text-primary shadow-lg shadow-primary/20' : 'bg-foreground/[0.02] border-border/50 text-foreground/20'}`}>
                    {tab.count.toString().padStart(2, '0')}
                  </span>
                  {consoleTab === tab.id && (
                    <motion.div
                      layoutId="tab-active-line"
                      className="absolute bottom-0 left-0 right-0 h-1.5 bg-primary rounded-t-full shadow-[0_-8px_20px_rgba(var(--primary-rgb),0.4)]"
                    />
                  )}
                </button>
              ))}
            </div>
          </div>

          <AnimatePresence mode="wait">
            {consoleTab === 'batches' ? (
              <motion.div
                key="batches"
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                className="space-y-8"
              >
                <div className="flex items-center justify-between px-4">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
                      <Users className="w-6 h-6" />
                    </div>
                    <div>
                      <h2 className="text-2xl font-black tracking-tight uppercase text-foreground">Active Groups</h2>
                      <p className="text-[10px] font-black text-foreground/30 uppercase tracking-[0.2em]">{batches.length} Groups Organized</p>
                    </div>
                  </div>
                </div>

                {isFetchingBatches ? (
                  <div className="h-80 rounded-[3.5rem] border-2 border-white/5 bg-card/20 flex flex-col items-center justify-center backdrop-blur-3xl shadow-2xl relative overflow-hidden">
                    <div className="absolute inset-0 bg-primary/[0.02] animate-pulse" />
                    <Loader className="w-12 h-12 text-primary animate-spin mb-6 relative z-10" />
                    <p className="text-[11px] font-black text-foreground/30 uppercase tracking-[0.4em] animate-pulse relative z-10">Loading Groups</p>
                  </div>
                ) : batches.length === 0 ? (
                  <div className="h-[400px] rounded-[3.5rem] border-2 border-dashed border-border bg-foreground/[0.01] flex flex-col items-center justify-center p-16 text-center backdrop-blur-3xl group">
                    <div className="w-28 h-28 bg-foreground/[0.02] rounded-[2.5rem] flex items-center justify-center mb-8 border border-border group-hover:scale-110 transition-transform duration-700">
                      <Users className="w-12 h-12 text-foreground/10" />
                    </div>
                    <h3 className="text-3xl font-black uppercase tracking-tight mb-4 text-foreground">No Groups Found</h3>
                    <p className="text-foreground/40 max-w-sm mb-10 text-lg font-medium italic opacity-70">
                      <p className="text-foreground/40 text-lg font-medium mb-10 max-w-sm mx-auto italic opacity-70">
                        Create a student group to manage assignments and track progress for specific students.
                      </p>
                    </p>
                    <motion.button
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      onClick={() => { setSelectedClassroomId(activeClassroom.id); setModalType('batch'); }}
                      className="bg-primary hover:bg-primary/90 text-white px-12 py-5 rounded-2xl font-black uppercase text-[11px] tracking-[0.3em] transition-all shadow-xl shadow-primary/20"
                    >
                      Create Group
                    </motion.button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
                    {batches.map((batch, idx) => (
                      <motion.div
                        key={batch.id}
                        initial={{ opacity: 0, scale: 0.95, y: 30 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        transition={{ delay: idx * 0.1, duration: 0.6 }}
                        whileHover={{ y: -12, backgroundColor: 'rgba(var(--foreground), 0.03)' }}
                        className="group relative p-12 rounded-[3.5rem] bg-card/30 backdrop-blur-3xl border-2 border-white/10 transition-all duration-700 overflow-hidden shadow-[0_32px_64px_-16px_rgba(0,0,0,0.15)] hover:shadow-[0_64px_128px_-32px_rgba(0,0,0,0.3)]"
                      >
                        <div className="absolute top-0 right-0 w-48 h-48 bg-primary/10 rounded-full blur-[100px] -translate-y-1/2 translate-x-1/2 group-hover:bg-primary/20 transition-colors duration-700" />

                        <div className="flex justify-between items-start mb-12">
                          <div>
                            <div className="flex items-center gap-3 mb-3">
                              <span className="text-[10px] font-black text-primary uppercase tracking-[0.3em]">Student Group</span>
                              <div className="w-1.5 h-1.5 rounded-full bg-primary/30 animate-pulse" />
                            </div>
                            <h3 className="text-3xl font-black tracking-tighter uppercase text-foreground group-hover:text-primary transition-colors duration-500 leading-none">{batch.name}</h3>
                            <p className="text-foreground/40 text-base font-medium mt-4 leading-relaxed max-w-[300px]">
                              {batch.description || 'A group for specific students in this class.'}
                            </p>
                          </div>
                          <div className="px-8 py-6 rounded-3xl bg-foreground/[0.03] border border-border flex flex-col items-center shadow-inner group-hover/card:scale-105 transition-transform duration-500">
                            <span className="text-4xl font-black text-foreground leading-none">{batch.student_count || 0}</span>
                            <span className="text-[9px] font-black text-foreground/30 uppercase tracking-[0.25em] mt-2">Students</span>
                          </div>
                        </div>

                        <div className="p-8 rounded-3xl bg-background/60 border border-border/80 mb-12 group/code relative overflow-hidden backdrop-blur-3xl">
                          <div className="absolute inset-0 bg-primary/[0.01] opacity-0 group-hover/code:opacity-100 transition-opacity" />
                          <div className="flex items-center justify-between relative z-10">
                            <div className="flex items-center gap-6">
                              <div className="w-14 h-14 rounded-2xl bg-foreground/[0.03] border border-border flex items-center justify-center text-primary group-hover/code:scale-110 group-hover/code:rotate-6 transition-all duration-700">
                                <Terminal className="w-6 h-6" />
                              </div>
                              <div>
                                <p className="text-[11px] font-black text-foreground/20 uppercase tracking-[0.3em] mb-2">Join Code</p>
                                <span className="font-mono text-2xl font-black text-foreground/80 tracking-[0.3em] group-hover:text-primary transition-colors">{batch.join_code}</span>
                              </div>
                            </div>
                            <motion.button
                              whileHover={{ scale: 1.1, rotate: 5 }}
                              whileTap={{ scale: 0.9 }}
                              onClick={() => { navigator.clipboard.writeText(batch.join_code); toast.success('Access code copied.'); }}
                              className="p-5 rounded-2xl bg-foreground/[0.03] border border-border hover:bg-primary hover:text-white transition-all text-foreground/30 shadow-lg"
                            >
                              <Copy className="w-6 h-6" />
                            </motion.button>
                          </div>
                        </div>

                        <div className="flex items-center justify-between pt-2">
                          <div className="flex -space-x-4">
                            {[...Array(Math.min(5, batch.student_count || 0))].map((_, i) => (
                              <div key={i} className="w-12 h-12 rounded-2xl border-4 border-background bg-card flex items-center justify-center text-[11px] font-black text-foreground/40 shadow-2xl transition-transform hover:-translate-y-2 hover:z-20 relative">
                                S{i + 1}
                              </div>
                            ))}
                            {batch.student_count > 5 && (
                              <div className="w-12 h-12 rounded-2xl border-4 border-background bg-primary text-white flex items-center justify-center text-[12px] font-black shadow-2xl relative z-10">
                                +{batch.student_count - 5}
                              </div>
                            )}
                          </div>
                          <button
                            onClick={() => { if (window.confirm('Delete this group? All student data in this group will be unassigned.')) toast.error('Super-admin authorization required.'); }}
                            className="w-12 h-12 rounded-2xl flex items-center justify-center text-foreground/5 hover:bg-red-500/10 hover:text-red-400 transition-all duration-500"
                          >
                            <Trash2 className="w-6 h-6" />
                          </button>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                )}
              </motion.div>
            ) : consoleTab === 'tasks' ? (
              <motion.div
                key="tasks"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-8"
              >
                <div className="flex items-center justify-between px-4">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
                      <ListTodo className="w-6 h-6" />
                    </div>
                    <div>
                      <h2 className="text-2xl font-black tracking-tight uppercase text-foreground">Assignments</h2>
                      <p className="text-[10px] font-black text-foreground/30 uppercase tracking-[0.2em]">{assignments.length} Assignments</p>
                    </div>
                  </div>
                </div>

                {isFetchingAssignments ? (
                  <div className="h-80 rounded-[3.5rem] border-2 border-white/5 bg-card/20 flex flex-col items-center justify-center backdrop-blur-3xl shadow-2xl relative overflow-hidden">
                    <div className="absolute inset-0 bg-primary/[0.02] animate-pulse" />
                    <Loader className="w-12 h-12 text-primary animate-spin mb-6 relative z-10" />
                    <p className="text-[11px] font-black text-foreground/30 uppercase tracking-[0.4em] animate-pulse relative z-10">Loading Assignments</p>
                  </div>
                ) : assignments.length === 0 ? (
                  <div className="h-[400px] rounded-[3.5rem] border-2 border-dashed border-border bg-foreground/[0.01] flex flex-col items-center justify-center p-16 text-center backdrop-blur-3xl group">
                    <div className="w-28 h-28 bg-foreground/[0.02] rounded-[2.5rem] flex items-center justify-center mb-8 border border-border group-hover:scale-110 transition-transform duration-700">
                      <Rocket className="w-12 h-12 text-foreground/10" />
                    </div>
                    <h3 className="text-3xl font-black uppercase tracking-tight mb-4 text-foreground">No Assignments Found</h3>
                    <p className="text-foreground/40 max-w-sm mb-10 text-lg font-medium italic opacity-70">
                      Create your first assignment to begin tracking student progress and accuracy.
                    </p>
                    <motion.button
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      onClick={() => setShowTaskModal(true)}
                      className="bg-primary hover:bg-primary/90 text-white px-12 py-5 rounded-2xl font-black uppercase text-[11px] tracking-[0.3em] transition-all shadow-xl shadow-primary/20"
                    >
                      Create New Assignment
                    </motion.button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-8">
                    {assignments.map((assignment, idx) => (
                      <motion.div
                        key={assignment.id}
                        initial={{ opacity: 0, x: -30 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: idx * 0.05, duration: 0.5 }}
                        className="group relative p-8 lg:p-10 rounded-[2.5rem] bg-card/30 backdrop-blur-3xl border-2 border-white/5 hover:border-primary/20 transition-all duration-500 overflow-hidden flex flex-col md:flex-row md:items-center justify-between gap-10 shadow-xl hover:shadow-2xl"
                      >
                        <div className="absolute inset-0 bg-primary/[0.01] opacity-0 group-hover:opacity-100 transition-opacity" />

                        <div className="flex items-center gap-10 relative z-10">
                          <div className="w-20 h-20 rounded-[1.75rem] bg-gradient-to-br from-primary to-indigo-600 flex items-center justify-center text-white shadow-2xl group-hover:rotate-3 transition-transform duration-500">
                            <FileText className="w-8 h-8" />
                          </div>
                          <div>
                            <div className="flex items-center gap-3 mb-3">
                              <span className="text-[10px] font-black text-primary uppercase tracking-[0.3em]">Assignment Status</span>
                              <div className="w-1 h-1 rounded-full bg-primary/30" />
                              <span className="text-[10px] font-black text-foreground/30 uppercase tracking-[0.2em]">{new Date(assignment.created_at || Date.now()).toLocaleDateString()}</span>
                            </div>
                            <h3 className="text-3xl font-black tracking-tighter uppercase text-foreground group-hover:text-primary transition-colors duration-500 mb-4 leading-none">{assignment.title}</h3>
                            <div className="flex flex-wrap items-center gap-8">
                              <div className="flex items-center gap-3 px-4 py-2 rounded-xl bg-foreground/[0.05] border border-border text-[11px] font-black text-foreground/50 uppercase tracking-widest shadow-inner">
                                <Terminal className="w-4 h-4 text-primary" />
                                {assignment.language}
                              </div>
                              <div className="flex items-center gap-10 text-[11px] font-black uppercase tracking-[0.2em] text-foreground/20">
                                <span className="flex items-center gap-3">
                                  <div className="w-2 h-2 rounded-full bg-blue-500/50" />
                                  {assignment.test_case_count} Test Cases
                                </span>
                                <span className="flex items-center gap-3">
                                  <div className="w-2 h-2 rounded-full bg-emerald-500/50" />
                                  {assignment.submission_count} Submissions
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-4 relative z-10">
                          {[
                            { icon: Users, title: 'Submission Analytics', onClick: () => handleOpenStatsModal(assignment), hoverClass: 'hover:bg-blue-500/10 hover:text-blue-400', color: 'text-blue-400' },
                            { icon: Settings, title: 'Modify Specs', onClick: () => handleEditAssignment(assignment), hoverClass: 'hover:bg-foreground/[0.05] hover:text-foreground', color: 'text-foreground' },
                            { icon: Trash2, title: 'Delete Assignment', onClick: () => handleDeleteAssignment(assignment.id), hoverClass: 'hover:bg-red-500/10 hover:text-red-500', color: 'text-red-500' }
                          ].map((action, i) => (
                            <motion.button
                              key={i}
                              whileHover={{ scale: 1.1, y: -2 }}
                              whileTap={{ scale: 0.9 }}
                              title={action.title}
                              onClick={action.onClick}
                              className={`p-5 rounded-2xl bg-foreground/[0.02] border border-border transition-all text-foreground/20 ${action.hoverClass} shadow-lg`}
                            >
                              <action.icon className="w-6 h-6" />
                            </motion.button>
                          ))}
                        </div>
                      </motion.div>
                    ))}
                  </div>
                )}
              </motion.div>
            ) : (
              <motion.div
                key="contests"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-6"
              >
                <div className="flex items-center gap-4 px-4">
                  <div className="w-12 h-12 rounded-2xl bg-orange-500/10 border border-orange-500/20 flex items-center justify-center text-orange-400">
                    <Trophy className="w-6 h-6" />
                  </div>
                  <div>
                    <h2 className="text-2xl font-black tracking-tight uppercase text-foreground">Classroom Challenges</h2>
                    <p className="text-[10px] font-black text-foreground/30 uppercase tracking-[0.2em]">{contests.length} Contest{contests.length !== 1 ? 's' : ''}</p>
                  </div>
                </div>

                {isFetchingContests ? (
                  <div className="h-60 rounded-[3rem] border-2 border-white/5 bg-card/20 flex flex-col items-center justify-center backdrop-blur-3xl">
                    <Loader className="w-10 h-10 text-orange-400 animate-spin mb-4" />
                    <p className="text-[11px] font-black text-foreground/30 uppercase tracking-[0.3em] animate-pulse">Loading Challenges</p>
                  </div>
                ) : contests.length === 0 ? (
                  <div className="h-[320px] rounded-[3rem] border-2 border-dashed border-border bg-foreground/[0.01] flex flex-col items-center justify-center p-12 text-center">
                    <Trophy className="w-14 h-14 text-foreground/10 mb-4" />
                    <h3 className="text-2xl font-black uppercase tracking-tight mb-3 text-foreground">No Challenges Yet</h3>
                    <p className="text-foreground/40 max-w-xs mb-8 font-medium">Create a timed contest for students in this classroom.</p>
                    <motion.button
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      onClick={() => setShowCreateContestModal(true)}
                      className="bg-orange-500/10 text-orange-400 border border-orange-500/20 px-10 py-4 rounded-2xl font-black uppercase text-[11px] tracking-[0.3em] hover:bg-orange-500/20 transition-all"
                    >
                      Create First Challenge
                    </motion.button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {contests.map((contest: any, idx: number) => {
                      const statusColor = contest.status === 'running'
                        ? 'text-green-400 bg-green-500/10 border-green-500/20'
                        : contest.status === 'upcoming'
                          ? 'text-yellow-400 bg-yellow-500/10 border-yellow-500/20'
                          : 'text-foreground/40 bg-foreground/5 border-border';
                      return (
                        <motion.div
                          key={contest.id}
                          initial={{ opacity: 0, y: 20 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: idx * 0.07 }}
                          className="group relative p-6 rounded-[2rem] bg-card/30 backdrop-blur-3xl border-2 border-white/10 transition-all duration-500 overflow-hidden shadow-xl"
                        >
                          <div className="flex items-start justify-between mb-3">
                            <h3 className="font-black text-xl text-foreground truncate mr-2">{contest.title}</h3>
                            <span className={`shrink-0 px-2 py-1 rounded-lg text-[10px] font-black uppercase tracking-wide border ${statusColor}`}>
                              {contest.status === 'running' ? '● LIVE' : contest.status}
                            </span>
                          </div>
                          <div className="text-xs text-foreground/40 mb-4 space-y-1">
                            <div>{contest.problem_count} problem{contest.problem_count !== 1 ? 's' : ''} · {contest.visibility}</div>
                            <div>Start: {new Date(contest.start_time).toLocaleString()}</div>
                            <div>End: {new Date(contest.end_time).toLocaleString()}</div>
                          </div>
                          <div className="flex items-center gap-3">
                            <motion.button
                              whileHover={{ scale: 1.05 }}
                              whileTap={{ scale: 0.95 }}
                              onClick={() => navigate(`/contest/${contest.id}`)}
                              className="flex-1 py-2.5 rounded-xl font-black uppercase text-[10px] tracking-widest bg-orange-500/10 text-orange-400 border border-orange-500/20 hover:bg-orange-500/20 transition-all"
                            >
                              View Contest
                            </motion.button>
                            {contest.status === 'upcoming' && (
                              <motion.button
                                whileHover={{ scale: 1.05 }}
                                whileTap={{ scale: 0.95 }}
                                onClick={() => handleDeleteContest(contest.id)}
                                className="p-2.5 rounded-xl bg-red-500/5 text-red-500/40 hover:bg-red-500/10 hover:text-red-400 border border-transparent hover:border-red-500/20 transition-all"
                                title="Delete contest"
                              >
                                <Trash2 className="w-4 h-4" />
                              </motion.button>
                            )}
                          </div>
                        </motion.div>
                      );
                    })}
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Create Contest Modal */}
          {contestModalPortal}

          {/* New Task Modal */}
          {
            showTaskModal && createPortal(
              <div className="fixed inset-0 bg-background/60 backdrop-blur-md flex items-center justify-center z-[100] p-4">
                <div className="bg-card rounded-[3.5rem] w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col shadow-2xl border-2 border-border animate-in zoom-in-95 duration-500">
                  {/* Header */}
                  <div className="p-10 border-b border-border flex justify-between items-center bg-foreground/[0.02] relative overflow-hidden shrink-0">
                    <div className="absolute top-0 right-0 w-48 h-48 bg-primary/10 rounded-full blur-[100px] -translate-y-1/2 translate-x-1/2" />
                    <div className="flex items-center gap-6 relative z-10">
                      <div className="w-16 h-16 bg-gradient-to-br from-primary via-indigo-600 to-primary rounded-[2rem] flex items-center justify-center text-white shadow-xl shadow-primary/20 animate-gradient-xy">
                        {taskStep === 1 ? <FileText className="w-8 h-8" /> : taskStep === 2 ? <BrainCircuit className="w-8 h-8" /> : <Rocket className="w-8 h-8" />}
                      </div>
                      <div>
                        <h2 className="text-3xl font-black text-foreground uppercase tracking-tighter leading-none mb-2">
                          {taskStep === 1 ? 'Details' : taskStep === 2 ? 'Test Cases' : 'Review'}
                        </h2>
                        <div className="flex items-center gap-3">
                          <span className="text-[11px] font-black text-primary uppercase tracking-[0.3em]">Phase {taskStep} of 3</span>
                          <div className="flex gap-1">
                            {[1, 2, 3].map(i => (
                              <div key={i} className={`w-3 h-1 rounded-full transition-all duration-500 ${taskStep >= i ? 'bg-primary w-6' : 'bg-primary/20'}`} />
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 relative z-10">
                      <motion.button
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                        onClick={() => setShowAiPanel(p => !p)}
                        className={`flex items-center gap-3 px-6 py-3 rounded-2xl font-black uppercase text-[11px] tracking-widest transition-all border-2 ${showAiPanel
                          ? 'bg-primary text-white border-primary shadow-xl shadow-primary/30'
                          : 'bg-primary/5 text-primary border-primary/20 hover:bg-primary/10'}`}
                      >
                        {showAiPanel ? <ChevronUp className="w-4 h-4" /> : <Wand2 className="w-4 h-4" />}
                        {showAiPanel ? 'Close AI' : 'AI Generate'}
                      </motion.button>
                      <button onClick={() => { setShowTaskModal(false); setShowAiPanel(false); }} className="p-4 hover:bg-foreground/5 rounded-2xl transition-all text-foreground/20 hover:text-foreground border border-transparent hover:border-border">
                        <X className="w-6 h-6" />
                      </button>
                    </div>
                  </div>

                  {/* AI Generation Panel */}
                  <AnimatePresence>
                    {showAiPanel && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="border-b-2 border-primary/10 bg-gradient-to-br from-primary/[0.03] to-indigo-500/[0.03] overflow-hidden"
                      >
                        <div className="p-10 space-y-8 relative">
                          <div className="absolute top-0 right-0 p-8 opacity-5">
                            <BrainCircuit className="w-32 h-32 text-primary" />
                          </div>

                          <div className="flex items-center gap-4 mb-2 relative z-10">
                            <div className="w-12 h-12 bg-primary rounded-2xl flex items-center justify-center text-white shadow-xl shadow-primary/30">
                              <Wand2 className="w-6 h-6" />
                            </div>
                            <div>
                              <p className="text-lg font-black text-foreground uppercase tracking-tight">AI Assistant</p>
                              <div className="flex items-center gap-2">
                                <span className="text-[10px] font-black text-primary uppercase tracking-[0.3em] font-mono">AI_POWERED_ASSISTANT</span>
                                <div className="w-1.5 h-1.5 bg-primary rounded-full animate-pulse" />
                              </div>
                            </div>
                          </div>

                          <div className="space-y-4 relative z-10">
                            <label className="text-[11px] font-black text-foreground/40 uppercase tracking-[0.4em] flex items-center gap-2">
                              <Sparkles className="w-4 h-4 text-primary" />
                              Describe the task
                            </label>
                            <textarea
                              placeholder='e.g. "Create a Python assignment for binary search..."'
                              className="w-full px-8 py-6 bg-background border-2 border-border focus:border-primary rounded-[2rem] transition-all font-medium placeholder:text-foreground/20 outline-none h-32 resize-none text-base shadow-inner text-foreground"
                              value={aiPrompt}
                              onChange={(e) => setAiPrompt(e.target.value)}
                              onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) generateWithAI(); }}
                            />
                          </div>

                          <div className="space-y-4 relative z-10">
                            <label className="text-[11px] font-black text-foreground/40 uppercase tracking-[0.4em] flex items-center gap-2">
                              <Terminal className="w-4 h-4 text-primary" />
                              Extra constraints (Optional)
                            </label>
                            <input
                              type="text"
                              placeholder='e.g. "Must use recursion, 2s time limit..."'
                              className="w-full px-8 py-5 bg-background border-2 border-border focus:border-primary rounded-[1.5rem] transition-all font-medium placeholder:text-foreground/20 outline-none text-sm shadow-inner text-foreground"
                              value={aiContext}
                              onChange={(e) => setAiContext(e.target.value)}
                              onKeyDown={(e) => { if (e.key === 'Enter') generateWithAI(); }}
                            />
                          </div>

                          <div className="flex gap-4 relative z-10">
                            <motion.button
                              whileHover={{ scale: 1.02 }}
                              whileTap={{ scale: 0.98 }}
                              onClick={generateWithAI}
                              disabled={isGeneratingAi || !aiPrompt.trim()}
                              className="flex-1 py-5 bg-primary text-white rounded-2xl font-black uppercase text-[11px] tracking-[0.3em] hover:bg-primary/90 transition-all shadow-2xl shadow-primary/30 disabled:opacity-50 flex items-center justify-center gap-4"
                            >
                              {isGeneratingAi
                                ? <><Loader className="w-6 h-6 animate-spin" /> Generating Assignment...</>
                                : <><Sparkles className="w-6 h-6" /> Generate Assignment</>
                              }
                            </motion.button>
                            <motion.button
                              whileHover={{ scale: 1.02 }}
                              whileTap={{ scale: 0.98 }}
                              onClick={() => { setShowAiPanel(false); setAiPrompt(''); setAiContext(''); }}
                              className="px-8 py-5 bg-card border-2 border-border rounded-2xl text-foreground/40 font-black uppercase text-[11px] tracking-[0.3em] hover:border-foreground/30 hover:text-foreground transition-all"
                            >
                              Cancel
                            </motion.button>
                          </div>

                          <div className="flex justify-center items-center gap-6 relative z-10">
                            <p className="text-[10px] font-black text-foreground/20 uppercase tracking-[0.4em]">⌘+Enter to execute</p>
                            <div className="w-1.5 h-1.5 rounded-full bg-foreground/10" />
                            <p className="text-[10px] font-black text-foreground/20 uppercase tracking-[0.4em]">Ready to assist</p>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Content Area */}
                  <div className="p-10 overflow-y-auto flex-1 custom-scrollbar">
                    {taskStep === 1 && (
                      <div className="space-y-10 animate-in fade-in slide-in-from-right-8 duration-700 p-2">
                        <div className="space-y-4">
                          <label className="text-[11px] font-black text-foreground/40 uppercase tracking-[0.4em] flex items-center gap-3">
                            <FileText className="w-5 h-5 text-primary" />
                            Assignment Title
                          </label>
                          <input
                            type="text"
                            placeholder="e.g. Binary Search Implementation"
                            className="w-full px-10 py-6 bg-foreground/[0.03] border-2 border-transparent focus:border-primary focus:bg-background rounded-[2rem] transition-all font-black text-2xl placeholder:text-foreground/10 outline-none shadow-inner text-foreground tracking-tight"
                            value={newTask.title}
                            onChange={(e) => setNewTask({ ...newTask, title: e.target.value })}
                          />
                        </div>

                        <div className="space-y-4">
                          <label className="text-[11px] font-black text-foreground/40 uppercase tracking-[0.4em] flex items-center gap-3">
                            <ListTodo className="w-5 h-5 text-primary" />
                            Instructions
                          </label>
                          <textarea
                            placeholder="Enter the assignment rules and objectives..."
                            className="w-full px-10 py-8 bg-foreground/[0.03] border-2 border-transparent focus:border-primary focus:bg-background rounded-[2rem] transition-all font-medium placeholder:text-foreground/10 outline-none h-48 resize-none shadow-inner leading-relaxed text-foreground text-lg"
                            value={newTask.description}
                            onChange={(e) => setNewTask({ ...newTask, description: e.target.value })}
                          />
                        </div>

                        <div className="space-y-6">
                          <label className="text-[11px] font-black text-foreground/40 uppercase tracking-[0.4em] flex items-center gap-3">
                            <Terminal className="w-5 h-5 text-primary" />
                            Programming Languages
                          </label>
                          <div className="grid grid-cols-3 gap-4">
                            {['python', 'java', 'cpp'].map((lang) => {
                              const isSelected = newTask.language.includes(lang);
                              return (
                                <motion.button
                                  key={lang}
                                  whileHover={{ y: -4 }}
                                  whileTap={{ scale: 0.95 }}
                                  onClick={() => {
                                    const currentLangs = [...newTask.language];
                                    if (isSelected) {
                                      if (currentLangs.length > 1) {
                                        setNewTask({ ...newTask, language: currentLangs.filter(l => l !== lang) });
                                      } else {
                                        toast.error('At least one programming language must be selected');
                                      }
                                    } else {
                                      setNewTask({ ...newTask, language: [...currentLangs, lang] });
                                    }
                                  }}
                                  className={`p-6 rounded-3xl border-2 font-black uppercase tracking-[0.2em] text-[10px] transition-all relative overflow-hidden ${isSelected
                                    ? 'bg-primary border-primary text-white shadow-xl shadow-primary/30'
                                    : 'bg-foreground/[0.03] border-border text-foreground/30 hover:border-primary/30 hover:text-primary'
                                    }`}
                                >
                                  {isSelected && (
                                    <div className="absolute top-2 right-2">
                                      <CheckCircle2 className="w-4 h-4" />
                                    </div>
                                  )}
                                  {lang === 'cpp' ? 'C++' : lang.toUpperCase()}
                                </motion.button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-8">
                          <div className="space-y-4">
                            <label className="text-[11px] font-black text-foreground/40 uppercase tracking-[0.4em] flex items-center gap-3">
                              <Clock className="w-5 h-5 text-primary" />
                              Time Limit (Min)
                            </label>
                            <input
                              type="number"
                              min="1"
                              placeholder="NO LIMIT"
                              className="w-full px-10 py-6 bg-foreground/[0.03] border-2 border-transparent focus:border-primary focus:bg-background rounded-[2rem] transition-all font-black text-xl placeholder:text-foreground/10 outline-none shadow-inner"
                              value={newTask.duration_minutes || ''}
                              onChange={(e) => setNewTask({ ...newTask, duration_minutes: e.target.value ? parseInt(e.target.value) : null })}
                            />
                          </div>
                          <div className="space-y-4">
                            <label className="text-[11px] font-black text-foreground/40 uppercase tracking-[0.4em] flex items-center gap-3">
                              <RefreshCw className="w-5 h-5 text-primary" />
                              Attempt Limit
                            </label>
                            <input
                              type="number"
                              min="1"
                              placeholder="UNLIMITED"
                              className="w-full px-10 py-6 bg-foreground/[0.03] border-2 border-transparent focus:border-primary focus:bg-background rounded-[2rem] transition-all font-black text-xl placeholder:text-foreground/10 outline-none shadow-inner"
                              value={newTask.max_attempts || ''}
                              onChange={(e) => setNewTask({ ...newTask, max_attempts: e.target.value ? parseInt(e.target.value) : null })}
                            />
                          </div>
                        </div>

                        <div className="space-y-4">
                          <label className="text-[11px] font-black text-foreground/40 uppercase tracking-[0.4em] flex items-center gap-3">
                            <Users className="w-5 h-5 text-primary" />
                            Assign to Group (Optional)
                          </label>
                          {batches.length > 0 ? (
                            <div className="grid grid-cols-2 gap-4 bg-foreground/[0.02] p-6 rounded-[2.5rem] border-2 border-border/50">
                              {batches.map((batch) => {
                                const isSelected = newTask.batch_ids.includes(batch.id);
                                return (
                                  <motion.button
                                    key={batch.id}
                                    whileHover={{ scale: 1.02 }}
                                    whileTap={{ scale: 0.98 }}
                                    onClick={() => {
                                      if (isSelected) {
                                        setNewTask({ ...newTask, batch_ids: newTask.batch_ids.filter(id => id !== batch.id) });
                                      } else {
                                        setNewTask({ ...newTask, batch_ids: [...newTask.batch_ids, batch.id] });
                                      }
                                    }}
                                    className={`p-5 rounded-2xl border-2 text-left transition-all flex items-center justify-between ${isSelected
                                      ? 'bg-primary/10 border-primary shadow-lg shadow-primary/5'
                                      : 'bg-background border-transparent hover:border-border'
                                      }`}
                                  >
                                    <span className={`text-[11px] font-black uppercase tracking-widest ${isSelected ? 'text-primary' : 'text-foreground/40'}`}>
                                      {batch.name}
                                    </span>
                                    {isSelected && <CheckCircle2 className="w-5 h-5 text-primary" />}
                                  </motion.button>
                                );
                              })}
                            </div>
                          ) : (
                            <div className="p-10 bg-foreground/[0.02] rounded-[2.5rem] border-2 border-dashed border-border/60 text-center">
                              <p className="text-[11px] font-black text-foreground/20 uppercase tracking-[0.4em]">NO GROUPS FOUND</p>
                            </div>
                          )}
                          <div className="flex items-center gap-3 px-6 py-3 bg-primary/5 rounded-xl border border-primary/20">
                            <div className="w-2 h-2 rounded-full bg-primary animate-pulse" />
                            <p className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">
                              {newTask.batch_ids.length > 0
                                ? `Assigned to: ${batches.filter(b => newTask.batch_ids.includes(b.id)).map(b => b.name).join(', ')}`
                                : 'Available to all students'}
                            </p>
                          </div>
                        </div>
                      </div>
                    )}

                    {taskStep === 2 && (
                      <div className="space-y-10 animate-in fade-in slide-in-from-right-8 duration-700 p-2">
                        <div className="bg-primary/5 rounded-[2rem] p-8 border-2 border-primary/10 flex items-start gap-6 mb-8 relative overflow-hidden group">
                          <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2 group-hover:bg-primary/10 transition-colors duration-1000" />
                          <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center text-white shadow-lg shrink-0">
                            <BrainCircuit className="w-6 h-6" />
                          </div>
                          <div className="flex-1">
                            <div className="flex items-center justify-between mb-2">
                              <p className="text-base font-black text-foreground uppercase tracking-tight">Test Cases</p>
                              <motion.button
                                whileHover={{ scale: 1.05 }}
                                whileTap={{ scale: 0.95 }}
                                onClick={() => { setAiPrompt(`Generate 5 diverse test cases for: ${newTask.title}`); setShowAiPanel(true); }}
                                className="px-4 py-2 rounded-xl bg-primary/10 border border-primary/20 text-primary text-[10px] font-black uppercase tracking-widest flex items-center gap-2 hover:bg-primary/20 transition-all shadow-lg shadow-primary/5"
                              >
                                <Sparkles className="w-3.5 h-3.5" />
                                AI Generate
                              </motion.button>
                            </div>
                            <p className="text-sm font-medium text-foreground/50 leading-relaxed italic">
                              <span className="text-primary font-black ml-2 uppercase text-[10px] tracking-widest underline decoration-2 underline-offset-4">Public test cases are visible to students.</span>
                            </p>
                          </div>
                        </div>

                        <div className="space-y-6 max-h-[500px] overflow-y-auto pr-4 custom-scrollbar">
                          {newTask.test_cases.map((tc, idx) => (
                            <motion.div
                              key={idx}
                              initial={{ opacity: 0, scale: 0.95 }}
                              animate={{ opacity: 1, scale: 1 }}
                              transition={{ delay: idx * 0.05 }}
                              className="bg-card backdrop-blur-3xl rounded-[2.5rem] p-8 border-2 border-border shadow-xl relative group/tc hover:border-primary/20 transition-all duration-500"
                            >
                              <div className="absolute -left-4 top-10 w-10 h-10 bg-primary rounded-2xl flex items-center justify-center text-white text-xs font-black border-4 border-background shadow-xl shadow-primary/20 group-hover/tc:rotate-12 transition-transform">
                                {idx + 1}
                              </div>
                              <div className="grid grid-cols-2 gap-8 mb-6 ml-4">
                                <div className="space-y-3">
                                  <label className="text-[10px] font-black text-foreground/30 uppercase tracking-[0.4em] ml-2">Input</label>
                                  <textarea
                                    placeholder="e.g. 1 2 3"
                                    className="w-full px-6 py-4 bg-foreground/[0.03] border-2 border-transparent rounded-2xl text-[13px] font-mono outline-none focus:border-primary focus:bg-background h-28 resize-none text-foreground shadow-inner transition-all"
                                    value={tc.input}
                                    onChange={(e) => {
                                      const cases = [...newTask.test_cases];
                                      cases[idx].input = e.target.value;
                                      setNewTask({ ...newTask, test_cases: cases });
                                    }}
                                  />
                                </div>
                                <div className="space-y-3">
                                  <label className="text-[10px] font-black text-foreground/30 uppercase tracking-[0.4em] ml-2">Expected Output</label>
                                  <textarea
                                    placeholder="e.g. 6"
                                    className="w-full px-6 py-4 bg-foreground/[0.03] border-2 border-transparent rounded-2xl text-[13px] font-mono outline-none focus:border-primary focus:bg-background h-28 resize-none text-foreground shadow-inner transition-all"
                                    value={tc.expected_output}
                                    onChange={(e) => {
                                      const cases = [...newTask.test_cases];
                                      cases[idx].expected_output = e.target.value;
                                      setNewTask({ ...newTask, test_cases: cases });
                                    }}
                                  />
                                </div>
                              </div>
                              <div className="flex items-center justify-between gap-6 border-t-2 border-border/10 pt-6 ml-4">
                                <div className="flex items-center gap-4">
                                  <label className="text-[10px] font-black text-foreground/30 uppercase tracking-[0.3em]">Points:</label>
                                  <input
                                    type="number"
                                    min="0"
                                    value={tc.points}
                                    onChange={(e) => {
                                      const cases = [...newTask.test_cases];
                                      cases[idx].points = parseInt(e.target.value) || 0;
                                      setNewTask({ ...newTask, test_cases: cases });
                                    }}
                                    className="w-24 px-5 py-3 bg-background border-2 border-border rounded-xl text-sm font-black outline-none focus:border-primary text-foreground shadow-inner transition-all"
                                  />
                                </div>
                                <div className="flex items-center gap-4">
                                  <motion.button
                                    whileTap={{ scale: 0.95 }}
                                    onClick={() => {
                                      const cases = [...newTask.test_cases];
                                      cases[idx].is_sample = !cases[idx].is_sample;
                                      setNewTask({ ...newTask, test_cases: cases });
                                    }}
                                    className={`flex items-center gap-3 px-6 py-3 rounded-xl text-[10px] font-black uppercase tracking-[0.2em] transition-all border-2 ${tc.is_sample ? 'bg-primary/10 text-primary border-primary/20 shadow-lg shadow-primary/5' : 'bg-foreground/5 text-foreground/40 border-transparent hover:border-border'}`}
                                  >
                                    {tc.is_sample ? <><Eye className="w-4 h-4" /> Public</> : <><EyeOff className="w-4 h-4" /> Hidden</>}
                                  </motion.button>
                                  {newTask.test_cases.length > 1 && (
                                    <motion.button
                                      whileHover={{ scale: 1.1, rotate: -5 }}
                                      whileTap={{ scale: 0.9 }}
                                      onClick={() => {
                                        const cases = newTask.test_cases.filter((_, i) => i !== idx);
                                        setNewTask({ ...newTask, test_cases: cases });
                                      }}
                                      className="p-3 text-red-500/30 hover:bg-red-500/10 hover:text-red-500 rounded-xl transition-all border-2 border-transparent hover:border-red-500/20"
                                    >
                                      <Trash2 className="w-5 h-5" />
                                    </motion.button>
                                  )}
                                </div>
                              </div>
                            </motion.div>
                          ))}
                        </div>

                        <div className="flex gap-6 pt-6">
                          <motion.button
                            whileHover={{ scale: 1.02, y: -4 }}
                            whileTap={{ scale: 0.98 }}
                            onClick={() => setNewTask({ ...newTask, test_cases: [...newTask.test_cases, { input: '', expected_output: '', is_sample: false, points: 10 }] })}
                            className="flex-1 py-8 bg-primary/5 border-2 border-dashed border-primary/20 rounded-[2.5rem] text-primary font-black uppercase tracking-[0.4em] text-xs hover:bg-primary/10 transition-all flex items-center justify-center gap-4 shadow-xl shadow-primary/5 group"
                          >
                            <div className="w-10 h-10 rounded-2xl bg-primary/10 flex items-center justify-center group-hover:rotate-180 transition-transform duration-500">
                              <Plus className="w-5 h-5" />
                            </div>
                            Add Test Case
                          </motion.button>
                          <div className="relative flex-1">
                            <input
                              type="file"
                              id="logic-upload-new"
                              className="hidden"
                              accept=".txt,.json,.test"
                              onChange={(e) => handleTestCaseFileUpload(e, false)}
                            />
                            <motion.label
                              whileHover={{ scale: 1.02, y: -4 }}
                              whileTap={{ scale: 0.98 }}
                              htmlFor="logic-upload-new"
                              className="w-full py-8 bg-foreground/[0.02] border-2 border-dashed border-border rounded-[2.5rem] text-foreground/30 font-black uppercase tracking-[0.4em] text-xs hover:bg-foreground/[0.04] hover:border-foreground/30 transition-all flex items-center justify-center gap-4 cursor-pointer shadow-xl group"
                            >
                              <div className="w-10 h-10 rounded-2xl bg-foreground/5 flex items-center justify-center group-hover:scale-110 transition-transform">
                                <Upload className="w-5 h-5" />
                              </div>
                              Upload File
                            </motion.label>
                          </div>
                        </div>
                      </div>
                    )}

                    {taskStep === 3 && (
                      <div className="space-y-12 animate-in fade-in slide-in-from-right-8 duration-700 p-2">
                        <div className="bg-foreground/[0.02] rounded-[3rem] p-12 border-2 border-border text-center relative overflow-hidden group">
                          <div className="absolute inset-0 bg-primary/[0.01] opacity-0 group-hover:opacity-100 transition-opacity duration-1000" />
                          <div className="w-24 h-24 bg-gradient-to-br from-primary to-indigo-600 rounded-[2.5rem] flex items-center justify-center text-white mx-auto shadow-[0_24px_48px_-12px_rgba(var(--primary-rgb),0.5)] mb-8 group-hover:scale-110 transition-transform duration-700">
                            <CheckCircle2 className="w-10 h-10" />
                          </div>
                          <h3 className="text-4xl font-black text-foreground uppercase tracking-tighter mb-4">Review Details</h3>
                          <p className="text-foreground/40 font-medium text-lg leading-relaxed max-w-sm mx-auto italic opacity-70">Verify assignment details before assigning to students.</p>
                        </div>

                        <div className="space-y-6">
                          <div className="flex flex-col sm:flex-row justify-between items-center bg-foreground/[0.03] p-10 rounded-[2.5rem] border-2 border-border relative overflow-hidden group">
                            <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity" />
                            <div className="space-y-2 relative z-10 text-center sm:text-left">
                              <p className="text-[11px] font-black text-foreground/20 uppercase tracking-[0.4em] mb-2 font-mono">ASSIGNMENT_TITLE</p>
                              <p className="text-3xl font-black text-foreground tracking-tighter uppercase leading-none">{newTask.title}</p>
                            </div>
                            <div className="flex gap-3 relative z-10 mt-6 sm:mt-0">
                              {newTask.language.map(lang => (
                                <div key={lang} className="bg-background px-6 py-3 rounded-2xl shadow-xl border-2 border-border/50 text-xs font-black uppercase text-primary tracking-widest hover:border-primary/40 transition-colors">
                                  {lang === 'cpp' ? 'C++' : lang.toUpperCase()}
                                </div>
                              ))}
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-6">
                            <div className="bg-foreground/[0.02] p-10 rounded-[2.5rem] border-2 border-border group hover:bg-foreground/[0.04] transition-all">
                              <p className="text-[11px] font-black text-foreground/20 uppercase tracking-[0.4em] mb-4 font-mono">TEST_CASES</p>
                              <div className="flex items-center gap-4">
                                <div className="w-12 h-12 bg-primary/5 rounded-2xl flex items-center justify-center text-primary group-hover:rotate-12 transition-transform">
                                  <BrainCircuit className="w-6 h-6" />
                                </div>
                                <p className="text-3xl font-black text-foreground tracking-tighter">{newTask.test_cases.length.toString().padStart(2, '0')}</p>
                              </div>
                            </div>
                            <div className="bg-foreground/[0.02] p-10 rounded-[2.5rem] border-2 border-border group hover:bg-foreground/[0.04] transition-all">
                              <p className="text-[11px] font-black text-foreground/20 uppercase tracking-[0.4em] mb-4 font-mono">TARGET_CLASSROOM</p>
                              <div className="flex items-center gap-4 overflow-hidden">
                                <div className="w-12 h-12 bg-emerald-500/5 rounded-2xl flex items-center justify-center text-emerald-500 group-hover:rotate-12 transition-transform">
                                  <Archive className="w-6 h-6" />
                                </div>
                                <p className="text-2xl font-black text-foreground tracking-tighter uppercase truncate leading-none">{activeClassroom.name}</p>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Footer */}
                  <div className="p-10 border-t-2 border-border bg-foreground/[0.02] flex gap-4 shrink-0">
                    {taskStep > 1 && (
                      <motion.button
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={() => setTaskStep(prev => prev - 1)}
                        className="flex-1 py-5 rounded-[1.75rem] bg-foreground/[0.02] border-2 border-border text-foreground/40 font-black uppercase text-[11px] tracking-[0.3em] hover:bg-foreground/[0.04] transition-all flex items-center justify-center gap-3"
                      >
                        <ChevronLeft className="w-4 h-4" /> Previous Step
                      </motion.button>
                    )}
                    <motion.button
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={taskStep === 3 ? handleCreateAssignment : () => setTaskStep(prev => prev + 1)}
                      disabled={isCreatingAssignment || !newTask.title}
                      className="flex-[2] bg-primary text-white py-5 rounded-[1.75rem] font-black uppercase text-[11px] tracking-[0.3em] hover:bg-primary/90 transition-all shadow-2xl shadow-primary/20 flex items-center justify-center gap-4 disabled:opacity-50"
                    >
                      {isCreatingAssignment ? <Loader className="w-5 h-5 animate-spin" /> : taskStep === 3 ? <Rocket className="w-5 h-5" /> : <ChevronRight className="w-5 h-5" />}
                      {isCreatingAssignment ? 'SAVING...' : taskStep === 3 ? 'CREATE ASSIGNMENT' : 'NEXT STEP'}
                    </motion.button>
                  </div>
                </div>
              </div>,
              document.body
            )
          }

          {/* Delete Assignment Modal */}
          {
            showDeleteAssignmentModal && createPortal(
              <div className="fixed inset-0 bg-background/80 backdrop-blur-sm flex items-center justify-center p-4 z-[110]">
                <div className="bg-card rounded-[2.5rem] shadow-2xl w-full max-w-sm overflow-hidden flex flex-col border border-border animate-in zoom-in-95 duration-300">
                  <div className="p-8 text-center border-b border-border">
                    <div className="w-20 h-20 bg-red-500/10 rounded-[2rem] flex items-center justify-center text-red-500 mx-auto mb-6 shadow-inner">
                      <AlertTriangle className="w-8 h-8" />
                    </div>
                    <h2 className="text-2xl font-black text-foreground uppercase tracking-tight mb-2">Delete Confirmation</h2>
                    <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest px-4">This operation is permanent.</p>
                  </div>

                  <div className="p-8 bg-foreground/[0.02]">
                    <p className="text-sm font-medium text-foreground/60 text-center leading-relaxed">
                      Deleting this assignment will remove all <span className="text-foreground font-bold">test cases</span> and <span className="text-foreground font-bold">student submissions</span>. This cannot be undone.
                    </p>
                  </div>

                  <div className="p-8 pt-0 bg-foreground/[0.02] flex flex-col gap-3">
                    <button
                      onClick={confirmDeleteTask}
                      disabled={isDeletingAssignment}
                      className="w-full bg-red-600 text-white py-5 rounded-2xl font-black uppercase text-xs tracking-[0.2em] hover:bg-red-700 transition-all shadow-xl shadow-red-500/10 flex items-center justify-center gap-3 disabled:opacity-50 active:scale-95"
                    >
                      {isDeletingAssignment && <Loader className="w-4 h-4 animate-spin" />}
                      {isDeletingAssignment ? 'Deleting...' : 'Delete'}
                    </button>
                    <button
                      onClick={() => setShowDeleteAssignmentModal(false)}
                      disabled={isDeletingAssignment}
                      className="w-full py-4 text-muted-foreground font-black uppercase text-[10px] tracking-widest hover:text-foreground transition-colors disabled:opacity-50"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              </div>,
              document.body
            )
          }

          {/* Edit Assignment Modal */}
          {[
            statsAssignment && createPortal(
              <div className="fixed inset-0 bg-background/70 backdrop-blur-md flex items-center justify-center z-[100] p-4">
                <div className="bg-card rounded-[2rem] w-full max-w-3xl shadow-2xl border border-border animate-in zoom-in-95 duration-300 flex flex-col overflow-hidden">
                  <div className="p-7 border-b border-border flex justify-between items-center bg-foreground/[0.02]">
                    <div className="flex items-center gap-4">
                      <div className="w-11 h-11 bg-blue-500/10 rounded-2xl flex items-center justify-center text-blue-400 border border-blue-500/20">
                        <Users className="w-5 h-5" />
                      </div>
                      <div>
                        <h2 className="text-lg font-black uppercase tracking-tight text-foreground">Submission Stats</h2>
                        <p className="text-[10px] font-bold text-foreground/40 uppercase tracking-widest">{statsAssignment.title}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button onClick={() => handleOpenStatsModal(statsAssignment)} title="Refresh" className="p-3 hover:bg-foreground/5 rounded-2xl transition-all text-foreground/40 hover:text-foreground border border-transparent hover:border-border">
                        <RefreshCw className="w-5 h-5" />
                      </button>
                      <button onClick={() => setStatsAssignment(null)} className="p-3 hover:bg-foreground/5 rounded-2xl transition-all text-foreground/40 hover:text-foreground border border-transparent hover:border-border">
                        <X className="w-5 h-5" />
                      </button>
                    </div>
                  </div>

                  <div className="p-7 overflow-y-auto max-h-[70vh]">
                    {isLoadingStats ? (
                      <div className="flex flex-col items-center justify-center py-12 gap-4">
                        <Loader className="w-8 h-8 text-primary animate-spin" />
                        <p className="text-[10px] font-black text-foreground/30 uppercase tracking-widest">Loading stats...</p>
                      </div>
                    ) : submissionStats ? (
                      <div className="space-y-6">
                        {/* Summary cards */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          {[
                            { label: 'Total Students', value: submissionStats.summary.total_students, color: 'text-foreground', bg: 'bg-foreground/[0.04]', border: 'border-border' },
                            { label: 'Submitted', value: submissionStats.summary.submitted_count, color: 'text-blue-400', bg: 'bg-blue-500/10', border: 'border-blue-500/20' },
                            { label: 'Passed', value: submissionStats.summary.passed_count, color: 'text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-emerald-500/20' },
                            { label: 'Failed', value: submissionStats.summary.failed_count, color: 'text-red-400', bg: 'bg-red-500/10', border: 'border-red-500/20' },
                          ].map(card => (
                            <div key={card.label} className={`p-4 rounded-2xl ${card.bg} border ${card.border} text-center`}>
                              <div className={`text-3xl font-black ${card.color}`}>{card.value}</div>
                              <div className="text-[9px] font-black text-foreground/40 uppercase tracking-widest mt-1">{card.label}</div>
                            </div>
                          ))}
                        </div>
                        <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-foreground/[0.03] border border-border">
                          <div className="w-1.5 h-1.5 rounded-full bg-foreground/20" />
                          <p className="text-[10px] font-bold text-foreground/30 uppercase tracking-widest">
                            {submissionStats.summary.not_attempted_count} student{submissionStats.summary.not_attempted_count !== 1 ? 's' : ''} haven't attempted yet
                          </p>
                        </div>

                        {/* Per-student table */}
                        {submissionStats.students.length === 0 ? (
                          <div className="flex flex-col items-center justify-center py-10 gap-3 text-center">
                            <p className="font-black text-foreground/20 uppercase tracking-tight">No students enrolled</p>
                          </div>
                        ) : (
                          <div className="space-y-2">
                            <p className="text-[10px] font-black text-foreground/30 uppercase tracking-widest mb-3">Student Breakdown</p>
                            {submissionStats.students.map((s: any) => (
                              <div key={s.student_id} className={`flex items-center justify-between p-4 rounded-xl border gap-4 ${s.timer_expired ? 'bg-orange-500/[0.04] border-orange-500/20' : 'bg-foreground/[0.03] border-border'}`}>
                                <div className="min-w-0 flex-1 flex items-center gap-3">
                                  {s.timer_expired && (
                                    <button
                                      title="Time expired — click to reset timer"
                                      onClick={() => handleStatsUnlockStudent(s.student_id, s.student_name)}
                                      disabled={statsUnlockingStudentId === s.student_id}
                                      className="flex-shrink-0 w-9 h-9 rounded-xl bg-orange-500/15 border border-orange-500/30 flex items-center justify-center text-orange-400 hover:bg-orange-500 hover:text-white hover:border-orange-500 transition-all disabled:opacity-50"
                                    >
                                      {statsUnlockingStudentId === s.student_id ? (
                                        <Loader className="w-4 h-4 animate-spin" />
                                      ) : (
                                        <Lock className="w-4 h-4" />
                                      )}
                                    </button>
                                  )}
                                  <div className="min-w-0">
                                    <p className="font-black text-sm text-foreground truncate">{s.student_name}</p>
                                    <p className="text-[10px] text-foreground/40 mt-0.5 truncate">{s.student_email}</p>
                                  </div>
                                </div>
                                <div className="flex items-center gap-3 flex-shrink-0">
                                  {s.attempts === 0 ? (
                                    <span className="px-3 py-1 rounded-lg bg-foreground/[0.05] border border-border text-[10px] font-black text-foreground/30 uppercase tracking-widest">Not Attempted</span>
                                  ) : (
                                    <>
                                      <div className="text-center">
                                        <div className="text-sm font-black text-foreground">{s.attempts}</div>
                                        <div className="text-[9px] font-bold text-foreground/30 uppercase tracking-widest">Attempts</div>
                                      </div>
                                      <div className="text-center">
                                        <div className="text-sm font-black text-foreground">{s.best_score}<span className="text-foreground/30 text-xs">/{s.total_points}</span></div>
                                        <div className="text-[9px] font-bold text-foreground/30 uppercase tracking-widest">Score</div>
                                      </div>
                                      <span className={`px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest border ${s.passed
                                        ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                                        : 'bg-red-500/10 border-red-500/20 text-red-400'
                                        }`}>
                                        {s.passed ? 'Passed' : s.best_verdict || 'Failed'}
                                      </span>
                                      <button
                                        title="Watch code replay"
                                        onClick={() => handleWatchReplay(s.student_id, s.student_name)}
                                        disabled={replayLoadingStudentId === s.student_id}
                                        className="w-9 h-9 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary hover:bg-primary hover:text-white hover:border-primary transition-all disabled:opacity-50"
                                      >
                                        {replayLoadingStudentId === s.student_id
                                          ? <Loader className="w-4 h-4 animate-spin" />
                                          : <Film className="w-4 h-4" />
                                        }
                                      </button>
                                    </>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>,
              document.body
            ),

            replayViewer && createPortal(
              <CodeReplayViewer
                replayLog={replayViewer.replayLog}
                language={replayViewer.language}
                studentName={replayViewer.studentName}
                onClose={() => setReplayViewer(null)}
              />,
              document.body
            ),

            unlockAssignment && createPortal(
              <div className="fixed inset-0 bg-background/70 backdrop-blur-md flex items-center justify-center z-[100] p-4">
                <div className="bg-card rounded-[2rem] w-full max-w-lg shadow-2xl border border-border animate-in zoom-in-95 duration-300 flex flex-col overflow-hidden">
                  <div className="p-7 border-b border-border flex justify-between items-center bg-foreground/[0.02]">
                    <div className="flex items-center gap-4">
                      <div className="w-11 h-11 bg-amber-500/10 rounded-2xl flex items-center justify-center text-amber-500 border border-amber-500/20">
                        <LockOpen className="w-5 h-5" />
                      </div>
                      <div>
                        <h2 className="text-lg font-black uppercase tracking-tight text-foreground">Unlock Students</h2>
                        <p className="text-[10px] font-bold text-foreground/40 uppercase tracking-widest">{unlockAssignment.title}</p>
                      </div>
                    </div>
                    <button onClick={() => setUnlockAssignment(null)} className="p-3 hover:bg-foreground/5 rounded-2xl transition-all text-foreground/40 hover:text-foreground border border-transparent hover:border-border">
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  <div className="p-7 overflow-y-auto max-h-[60vh]">
                    {isLoadingLocked ? (
                      <div className="flex flex-col items-center justify-center py-12 gap-4">
                        <Loader className="w-8 h-8 text-primary animate-spin" />
                        <p className="text-[10px] font-black text-foreground/30 uppercase tracking-widest">Searching for locked students...</p>
                      </div>
                    ) : lockedStudents.length === 0 ? (
                      <div className="flex flex-col items-center justify-center py-12 gap-4 text-center">
                        <div className="w-16 h-16 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center">
                          <CheckCircle2 className="w-7 h-7 text-emerald-500" />
                        </div>
                        <div>
                          <p className="font-black text-foreground uppercase tracking-tight">All Clear</p>
                          <p className="text-sm text-foreground/40 mt-1">No students are currently locked out.</p>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <p className="text-[10px] font-bold text-foreground/30 uppercase tracking-widest mb-4">
                          {lockedStudents.length} student{lockedStudents.length !== 1 ? 's' : ''} locked — {unlockAssignment.max_attempts} attempt limit
                        </p>
                        {lockedStudents.map((s: any) => (
                          <div key={s.student_id} className="flex items-center justify-between p-4 rounded-xl bg-foreground/[0.03] border border-border">
                            <div>
                              <p className="font-black text-sm text-foreground">{s.student_name}</p>
                              <p className="text-[10px] text-foreground/40 mt-0.5">{s.student_email}</p>
                              <p className="text-[10px] font-bold text-amber-500 mt-1">
                                {s.attempts_used} / {s.max_attempts + s.extra_attempts} attempts used
                              </p>
                            </div>
                            <button
                              onClick={() => handleUnlockStudent(s.student_id, s.student_name)}
                              disabled={unlockingStudentId === s.student_id}
                              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-500 hover:bg-amber-500 hover:text-white font-black text-[10px] uppercase tracking-widest transition-all disabled:opacity-50"
                            >
                              {unlockingStudentId === s.student_id ? (
                                <Loader className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <LockOpen className="w-3.5 h-3.5" />
                              )}
                              Unlock
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>,
              document.body
            ),

            showEditAssignmentModal && editingAssignment && createPortal(
              <div className="fixed inset-0 bg-background/80 backdrop-blur-sm flex items-center justify-center z-[100] p-4">
                <div className="bg-card rounded-[2.5rem] w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col shadow-2xl border border-border animate-in zoom-in-95 duration-300">
                  <div className="p-10 border-b border-border flex justify-between items-center bg-foreground/[0.02] relative overflow-hidden shrink-0">
                    <div className="absolute top-0 right-0 w-48 h-48 bg-primary/10 rounded-full blur-[100px] -translate-y-1/2 translate-x-1/2" />
                    <div className="flex items-center gap-6 relative z-10">
                      <div className="w-16 h-16 bg-gradient-to-br from-primary via-indigo-600 to-primary rounded-[2rem] flex items-center justify-center text-white shadow-xl shadow-primary/20 animate-gradient-xy">
                        {editTaskStep === 1 ? <Settings className="w-8 h-8" /> : editTaskStep === 2 ? <BrainCircuit className="w-8 h-8" /> : <Rocket className="w-8 h-8" />}
                      </div>
                      <div>
                        <h2 className="text-3xl font-black text-foreground uppercase tracking-tighter leading-none mb-2">
                          {editTaskStep === 1 ? 'Details' : editTaskStep === 2 ? 'Test Cases' : 'Review'}
                        </h2>
                        <div className="flex items-center gap-3">
                          <span className="text-[11px] font-black text-primary uppercase tracking-[0.3em]">Phase {editTaskStep} of 3</span>
                          <div className="flex gap-1">
                            {[1, 2, 3].map(i => (
                              <div key={i} className={`w-3 h-1 rounded-full transition-all duration-500 ${editTaskStep >= i ? 'bg-primary w-6' : 'bg-primary/20'}`} />
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 relative z-10">
                      <motion.button
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                        onClick={() => setShowAiPanel(p => !p)}
                        className={`flex items-center gap-3 px-6 py-3 rounded-2xl font-black uppercase text-[11px] tracking-widest transition-all border-2 ${showAiPanel
                          ? 'bg-primary text-white border-primary shadow-xl shadow-primary/30'
                          : 'bg-primary/5 text-primary border-primary/20 hover:bg-primary/10'}`}
                      >
                        {showAiPanel ? <ChevronUp className="w-4 h-4" /> : <Wand2 className="w-4 h-4" />}
                        {showAiPanel ? 'Close Lab' : 'AI Generate'}
                      </motion.button>
                      <button onClick={() => { setShowEditAssignmentModal(false); setShowAiPanel(false); }} className="p-4 hover:bg-foreground/5 rounded-2xl transition-all text-foreground/20 hover:text-foreground border border-transparent hover:border-border">
                        <X className="w-6 h-6" />
                      </button>
                    </div>
                  </div>

                  {/* AI Generation Panel */}
                  <AnimatePresence>
                    {showAiPanel && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="border-b-2 border-primary/10 bg-gradient-to-br from-primary/[0.03] to-indigo-500/[0.03] overflow-hidden"
                      >
                        <div className="p-10 space-y-8 relative">
                          <div className="absolute top-0 right-0 p-8 opacity-5">
                            <BrainCircuit className="w-32 h-32 text-primary" />
                          </div>

                          <div className="flex items-center gap-4 mb-2 relative z-10">
                            <div className="w-12 h-12 bg-primary rounded-2xl flex items-center justify-center text-white shadow-xl shadow-primary/30">
                              <Wand2 className="w-6 h-6" />
                            </div>
                            <div>
                              <p className="text-lg font-black text-foreground uppercase tracking-tight">AI Assistant</p>
                              <div className="flex items-center gap-2">
                                <span className="text-[10px] font-black text-primary uppercase tracking-[0.3em] font-mono">SMART_EDITOR_ACTIVE</span>
                                <div className="w-1.5 h-1.5 bg-primary rounded-full animate-pulse" />
                              </div>
                            </div>
                          </div>

                          <div className="space-y-4 relative z-10">
                            <label className="text-[11px] font-black text-foreground/40 uppercase tracking-[0.4em] flex items-center gap-2">
                              <Sparkles className="w-4 h-4 text-primary" />
                              Describe the task
                            </label>
                            <textarea
                              placeholder='e.g. "Create a high-complexity binary search architect for senior Python evaluators..."'
                              className="w-full px-8 py-6 bg-background border-2 border-border focus:border-primary rounded-[2rem] transition-all font-medium placeholder:text-foreground/20 outline-none h-32 resize-none text-base shadow-inner text-foreground"
                              value={aiPrompt}
                              onChange={(e) => setAiPrompt(e.target.value)}
                              onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) generateWithAI(); }}
                            />
                          </div>

                          <div className="space-y-4 relative z-10">
                            <label className="text-[11px] font-black text-foreground/40 uppercase tracking-[0.4em] flex items-center gap-2">
                              <Terminal className="w-4 h-4 text-primary" />
                              Extra constraints (Optional)
                            </label>
                            <input
                              type="text"
                              placeholder='e.g. "Focus on logic, 2s time limit, recursion allowed..."'
                              className="w-full px-8 py-5 bg-background border-2 border-border focus:border-primary rounded-[1.5rem] transition-all font-medium placeholder:text-foreground/20 outline-none text-sm shadow-inner text-foreground"
                              value={aiContext}
                              onChange={(e) => setAiContext(e.target.value)}
                              onKeyDown={(e) => { if (e.key === 'Enter') generateWithAI(); }}
                            />
                          </div>

                          <div className="flex gap-4 relative z-10">
                            <motion.button
                              whileHover={{ scale: 1.02 }}
                              whileTap={{ scale: 0.98 }}
                              onClick={generateWithAI}
                              disabled={isGeneratingAi || !aiPrompt.trim()}
                              className="flex-1 py-5 bg-primary text-white rounded-2xl font-black uppercase text-[11px] tracking-[0.3em] hover:bg-primary/90 transition-all shadow-2xl shadow-primary/30 disabled:opacity-50 flex items-center justify-center gap-4"
                            >
                              {isGeneratingAi
                                ? <><Loader className="w-6 h-6 animate-spin" /> Generating Assignment...</>
                                : <><Sparkles className="w-6 h-6" /> Generate Assignment</>
                              }
                            </motion.button>
                            <motion.button
                              whileHover={{ scale: 1.02 }}
                              whileTap={{ scale: 0.98 }}
                              onClick={() => { setShowAiPanel(false); setAiPrompt(''); setAiContext(''); }}
                              className="px-8 py-5 bg-card border-2 border-border rounded-2xl text-foreground/40 font-black uppercase text-[11px] tracking-[0.3em] hover:border-foreground/30 hover:text-foreground transition-all"
                            >
                              Abort Lab
                            </motion.button>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                  {/* Module Content Area */}
                  <div className="p-10 overflow-y-auto flex-1 custom-scrollbar">
                    {editTaskStep === 1 && (
                      <div className="space-y-8">
                        <div className="space-y-4">
                          <label className="text-[11px] font-black text-foreground/40 uppercase tracking-[0.4em] flex items-center gap-3">
                            <FileText className="w-5 h-5 text-primary" />
                            Assignment Title
                          </label>
                          <input
                            type="text"
                            placeholder="e.g. Binary Search"
                            className="w-full px-10 py-6 bg-foreground/[0.03] border-2 border-transparent focus:border-primary focus:bg-background rounded-[2.5rem] transition-all font-black text-2xl placeholder:text-foreground/10 outline-none shadow-inner text-foreground tracking-tight"
                            value={editingAssignment.title}
                            onChange={(e) => setEditingAssignment({ ...editingAssignment, title: e.target.value })}
                          />
                        </div>

                        <div className="space-y-4">
                          <label className="text-[11px] font-black text-foreground/40 uppercase tracking-[0.4em] flex items-center gap-3">
                            <ListTodo className="w-5 h-5 text-primary" />
                            Instructions
                          </label>
                          <textarea
                            placeholder="Enter the assignment rules and objectives..."
                            className="w-full px-10 py-8 bg-foreground/[0.03] border-2 border-transparent focus:border-primary focus:bg-background rounded-[2.5rem] transition-all font-medium placeholder:text-foreground/10 outline-none h-48 resize-none shadow-inner leading-relaxed text-foreground text-lg"
                            value={editingAssignment.description}
                            onChange={(e) => setEditingAssignment({ ...editingAssignment, description: e.target.value })}
                          />
                        </div>

                        <div className="space-y-6">
                          <label className="text-[11px] font-black text-foreground/40 uppercase tracking-[0.4em] flex items-center gap-3">
                            <Terminal className="w-5 h-5 text-primary" />
                            Programming Languages
                          </label>
                          <div className="grid grid-cols-3 gap-4">
                            {['python', 'java', 'cpp'].map((lang) => {
                              const isSelected = editingAssignment.language.includes(lang);
                              return (
                                <motion.button
                                  key={lang}
                                  whileHover={{ y: -4 }}
                                  whileTap={{ scale: 0.95 }}
                                  onClick={() => {
                                    const currentLangs = [...editingAssignment.language];
                                    if (isSelected) {
                                      if (currentLangs.length > 1) {
                                        setEditingAssignment({ ...editingAssignment, language: currentLangs.filter(l => l !== lang) });
                                      } else {
                                        toast.error('At least one programming language must be selected');
                                      }
                                    } else {
                                      setEditingAssignment({ ...editingAssignment, language: [...currentLangs, lang] });
                                    }
                                  }}
                                  className={`p-6 rounded-3xl border-2 font-black uppercase tracking-[0.2em] text-[10px] transition-all relative overflow-hidden ${isSelected
                                    ? 'bg-primary border-primary text-white shadow-xl shadow-primary/30'
                                    : 'bg-foreground/[0.03] border-border text-foreground/30 hover:border-primary/30 hover:text-primary'
                                    }`}
                                >
                                  {isSelected && (
                                    <div className="absolute top-2 right-2">
                                      <CheckCircle2 className="w-4 h-4" />
                                    </div>
                                  )}
                                  {lang === 'cpp' ? 'C++' : lang.toUpperCase()}
                                </motion.button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-8">
                          <div className="space-y-4">
                            <label className="text-[11px] font-black text-foreground/40 uppercase tracking-[0.4em] flex items-center gap-3">
                              <Clock className="w-5 h-5 text-primary" />
                              Time Limit (Min)
                            </label>
                            <input
                              type="number"
                              min="1"
                              placeholder="NO LIMIT"
                              className="w-full px-10 py-6 bg-foreground/[0.03] border-2 border-transparent focus:border-primary focus:bg-background rounded-[2rem] transition-all font-black text-xl placeholder:text-foreground/10 outline-none shadow-inner text-foreground"
                              value={editingAssignment.duration_minutes || ''}
                              onChange={(e) => setEditingAssignment({ ...editingAssignment, duration_minutes: e.target.value ? parseInt(e.target.value) : null })}
                            />
                          </div>
                          <div className="space-y-4">
                            <label className="text-[11px] font-black text-foreground/40 uppercase tracking-[0.4em] flex items-center gap-3">
                              <RefreshCw className="w-5 h-5 text-primary" />
                              Attempt Limit
                            </label>
                            <input
                              type="number"
                              min="1"
                              placeholder="UNLIMITED"
                              className="w-full px-10 py-6 bg-foreground/[0.03] border-2 border-transparent focus:border-primary focus:bg-background rounded-[2rem] transition-all font-black text-xl placeholder:text-foreground/10 outline-none shadow-inner text-foreground"
                              value={editingAssignment.max_attempts || ''}
                              onChange={(e) => setEditingAssignment({ ...editingAssignment, max_attempts: e.target.value ? parseInt(e.target.value) : null })}
                            />
                          </div>
                        </div>

                        <div className="space-y-4">
                          <label className="text-[11px] font-black text-foreground/40 uppercase tracking-[0.4em] flex items-center gap-3">
                            <Users className="w-5 h-5 text-primary" />
                            Assign to Group (Optional)
                          </label>
                          {batches.length > 0 ? (
                            <div className="grid grid-cols-2 gap-4 bg-foreground/[0.02] p-6 rounded-[2.5rem] border-2 border-border/50">
                              {batches.map((batch) => {
                                const isSelected = editingAssignment.batch_ids.includes(batch.id);
                                return (
                                  <motion.button
                                    key={batch.id}
                                    whileHover={{ scale: 1.02 }}
                                    whileTap={{ scale: 0.98 }}
                                    onClick={() => {
                                      if (isSelected) {
                                        setEditingAssignment({ ...editingAssignment, batch_ids: editingAssignment.batch_ids.filter(id => id !== batch.id) });
                                      } else {
                                        setEditingAssignment({ ...editingAssignment, batch_ids: [...editingAssignment.batch_ids, batch.id] });
                                      }
                                    }}
                                    className={`p-5 rounded-2xl border-2 text-left transition-all flex items-center justify-between ${isSelected
                                      ? 'bg-primary/10 border-primary shadow-lg shadow-primary/5'
                                      : 'bg-background border-transparent hover:border-border'
                                      }`}
                                  >
                                    <span className={`text-[11px] font-black uppercase tracking-widest ${isSelected ? 'text-primary' : 'text-foreground/40'}`}>
                                      {batch.name}
                                    </span>
                                    {isSelected && <CheckCircle2 className="w-5 h-5 text-primary" />}
                                  </motion.button>
                                );
                              })}
                            </div>
                          ) : (
                            <div className="p-10 bg-foreground/[0.02] rounded-[2.5rem] border-2 border-dashed border-border/60 text-center">
                              <p className="text-[11px] font-black text-foreground/20 uppercase tracking-[0.4em]">NO GROUPS FOUND</p>
                            </div>
                          )}
                          <div className="flex items-center gap-3 px-6 py-3 bg-primary/5 rounded-xl border border-primary/20">
                            <div className="w-2 h-2 rounded-full bg-primary animate-pulse" />
                            <p className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">
                              {editingAssignment.batch_ids.length > 0
                                ? `Assigned to: ${batches.filter(b => editingAssignment.batch_ids.includes(b.id)).map(b => b.name).join(', ')}`
                                : 'Available to all students'}
                            </p>
                          </div>
                        </div>
                      </div>
                    )}

                    {editTaskStep === 2 && (
                      <div className="space-y-10 animate-in fade-in slide-in-from-right-8 duration-700 p-2">
                        <div className="bg-primary/5 rounded-[2rem] p-8 border-2 border-primary/10 flex items-start gap-6 mb-8 relative overflow-hidden group">
                          <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2 group-hover:bg-primary/10 transition-colors duration-1000" />
                          <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center text-white shadow-lg shrink-0">
                            <BrainCircuit className="w-6 h-6" />
                          </div>
                          <div className="flex-1">
                            <div className="flex items-center justify-between mb-2">
                              <p className="text-base font-black text-foreground uppercase tracking-tight">Test Cases</p>
                              <motion.button
                                whileHover={{ scale: 1.05 }}
                                whileTap={{ scale: 0.95 }}
                                onClick={() => { setAiPrompt(`Generate 5 diverse test cases for: ${editingAssignment.title}`); setShowAiPanel(true); }}
                                className="px-4 py-2 rounded-xl bg-primary/10 border border-primary/20 text-primary text-[10px] font-black uppercase tracking-widest flex items-center gap-2 hover:bg-primary/20 transition-all shadow-lg shadow-primary/5"
                              >
                                <Sparkles className="w-3.5 h-3.5" />
                                AI Suggest Case
                              </motion.button>
                            </div>
                            <p className="text-sm font-medium text-foreground/50 leading-relaxed italic">
                              <span className="text-primary font-black ml-2 uppercase text-[10px] tracking-widest underline decoration-2 underline-offset-4">Public test cases are visible to students.</span>
                            </p>
                          </div>
                        </div>

                        <div className="space-y-6">
                          {editingAssignment.test_cases.map((tc: any, idx: number) => (
                            <motion.div
                              key={idx}
                              initial={{ opacity: 0, scale: 0.95 }}
                              animate={{ opacity: 1, scale: 1 }}
                              transition={{ delay: idx * 0.1 }}
                              className="bg-card backdrop-blur-3xl rounded-[2.5rem] p-8 border-2 border-border shadow-xl relative group/tc hover:border-primary/20 transition-all duration-500"
                            >
                              <div className="absolute -left-4 top-10 w-10 h-10 bg-primary rounded-2xl flex items-center justify-center text-white text-xs font-black border-4 border-background shadow-xl shadow-primary/20 group-hover/tc:rotate-12 transition-transform">
                                {idx + 1}
                              </div>
                              <div className="grid grid-cols-2 gap-8 mb-6 ml-4">
                                <div className="space-y-3">
                                  <label className="text-[10px] font-black text-foreground/30 uppercase tracking-[0.4em] ml-2">Input</label>
                                  <textarea
                                    placeholder="e.g. 1 2 3"
                                    className="w-full px-6 py-4 bg-foreground/[0.03] border-2 border-transparent rounded-2xl text-[13px] font-mono outline-none focus:border-primary focus:bg-background h-28 resize-none text-foreground shadow-inner transition-all"
                                    value={tc.input}
                                    onChange={(e) => {
                                      const cases = [...editingAssignment.test_cases];
                                      cases[idx].input = e.target.value;
                                      setEditingAssignment({ ...editingAssignment, test_cases: cases });
                                    }}
                                  />
                                </div>
                                <div className="space-y-3">
                                  <label className="text-[10px] font-black text-foreground/30 uppercase tracking-[0.4em] ml-2">Expected Output</label>
                                  <textarea
                                    placeholder="e.g. 6"
                                    className="w-full px-6 py-4 bg-foreground/[0.03] border-2 border-transparent rounded-2xl text-[13px] font-mono outline-none focus:border-primary focus:bg-background h-28 resize-none text-foreground shadow-inner transition-all"
                                    value={tc.expected_output}
                                    onChange={(e) => {
                                      const cases = [...editingAssignment.test_cases];
                                      cases[idx].expected_output = e.target.value;
                                      setEditingAssignment({ ...editingAssignment, test_cases: cases });
                                    }}
                                  />
                                </div>
                              </div>
                              <div className="flex items-center justify-between gap-6 border-t-2 border-border/10 pt-6 ml-4">
                                <div className="flex items-center gap-4">
                                  <label className="text-[10px] font-black text-foreground/30 uppercase tracking-[0.3em]">Points:</label>
                                  <input
                                    type="number"
                                    min="0"
                                    value={tc.points}
                                    onChange={(e) => {
                                      const cases = [...editingAssignment.test_cases];
                                      cases[idx].points = parseInt(e.target.value) || 0;
                                      setEditingAssignment({ ...editingAssignment, test_cases: cases });
                                    }}
                                    className="w-24 px-5 py-3 bg-background border-2 border-border rounded-xl text-sm font-black outline-none focus:border-primary text-foreground shadow-inner transition-all"
                                  />
                                </div>
                                <div className="flex items-center gap-4">
                                  <motion.button
                                    whileTap={{ scale: 0.95 }}
                                    onClick={() => {
                                      const cases = [...editingAssignment.test_cases];
                                      cases[idx].is_sample = !cases[idx].is_sample;
                                      setEditingAssignment({ ...editingAssignment, test_cases: cases });
                                    }}
                                    className={`flex items-center gap-3 px-6 py-3 rounded-xl text-[10px] font-black uppercase tracking-[0.2em] transition-all border-2 ${tc.is_sample ? 'bg-primary/10 text-primary border-primary/20 shadow-lg shadow-primary/5' : 'bg-foreground/5 text-foreground/40 border-transparent hover:border-border'}`}
                                  >
                                    {tc.is_sample ? <><Eye className="w-4 h-4" /> Public</> : <><EyeOff className="w-4 h-4" /> Hidden</>}
                                  </motion.button>
                                  {editingAssignment.test_cases.length > 1 && (
                                    <motion.button
                                      whileHover={{ scale: 1.1, rotate: -5 }}
                                      whileTap={{ scale: 0.9 }}
                                      onClick={() => {
                                        const cases = editingAssignment.test_cases.filter((_: any, i: number) => i !== idx);
                                        setEditingAssignment({ ...editingAssignment, test_cases: cases });
                                      }}
                                      className="p-3 text-red-500/30 hover:bg-red-500/10 hover:text-red-500 rounded-xl transition-all border-2 border-transparent hover:border-red-500/20"
                                    >
                                      <Trash2 className="w-5 h-5" />
                                    </motion.button>
                                  )}
                                </div>
                              </div>
                            </motion.div>
                          ))}

                          <div className="flex gap-6 pt-6">
                            <motion.button
                              whileHover={{ scale: 1.02, y: -4 }}
                              whileTap={{ scale: 0.98 }}
                              onClick={() => setEditingAssignment({
                                ...editingAssignment,
                                test_cases: [...editingAssignment.test_cases, { input: '', expected_output: '', is_sample: false, points: 10 }]
                              })}
                              className="flex-1 py-8 bg-primary/5 border-2 border-dashed border-primary/20 rounded-[2.5rem] text-primary font-black uppercase tracking-[0.4em] text-xs hover:bg-primary/10 transition-all flex items-center justify-center gap-4 shadow-xl shadow-primary/5 group"
                            >
                              <div className="w-10 h-10 rounded-2xl bg-primary/10 flex items-center justify-center group-hover:rotate-180 transition-transform duration-500">
                                <Plus className="w-5 h-5" />
                              </div>
                              Add Test Case
                            </motion.button>

                            <div className="relative flex-1">
                              <input
                                type="file"
                                id="logic-upload-refine"
                                className="hidden"
                                accept=".txt,.json,.test"
                                onChange={(e) => handleTestCaseFileUpload(e, true)}
                              />
                              <motion.label
                                whileHover={{ scale: 1.02, y: -4 }}
                                whileTap={{ scale: 0.98 }}
                                htmlFor="logic-upload-refine"
                                className="w-full py-8 bg-foreground/[0.02] border-2 border-dashed border-border rounded-[2.5rem] text-foreground/30 font-black uppercase tracking-[0.4em] text-xs hover:bg-foreground/[0.04] hover:border-foreground/30 transition-all flex items-center justify-center gap-4 cursor-pointer shadow-xl group"
                              >
                                <div className="w-10 h-10 rounded-2xl bg-foreground/5 flex items-center justify-center group-hover:scale-110 transition-transform">
                                  <Upload className="w-5 h-5" />
                                </div>
                                Add Multiple
                              </motion.label>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {editTaskStep === 3 && (
                      <div className="space-y-12 animate-in fade-in slide-in-from-right-8 duration-700 p-2">
                        <div className="bg-foreground/[0.02] rounded-[3rem] p-12 border-2 border-border text-center relative overflow-hidden group">
                          <div className="absolute inset-0 bg-primary/[0.01] opacity-0 group-hover:opacity-100 transition-opacity duration-1000" />
                          <div className="w-24 h-24 bg-gradient-to-br from-primary to-indigo-600 rounded-[2.5rem] flex items-center justify-center text-white mx-auto shadow-[0_24px_48px_-12px_rgba(var(--primary-rgb),0.5)] mb-8 group-hover:scale-110 transition-transform duration-700">
                            <CheckCircle2 className="w-10 h-10" />
                          </div>
                          <h3 className="text-4xl font-black text-foreground uppercase tracking-tighter mb-4">Details Saved</h3>
                          <p className="text-foreground/40 font-medium text-lg leading-relaxed max-w-sm mx-auto italic opacity-70">Verify updated assignment details before saving.</p>
                        </div>

                        <div className="space-y-6">
                          <div className="flex flex-col sm:flex-row justify-between items-center bg-foreground/[0.03] p-10 rounded-[2.5rem] border-2 border-border relative overflow-hidden group">
                            <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity" />
                            <div className="space-y-2 relative z-10 text-center sm:text-left">
                              <p className="text-[11px] font-black text-foreground/20 uppercase tracking-[0.4em] mb-2 font-mono">ASSIGNMENT_TITLE</p>
                              <p className="text-3xl font-black text-foreground tracking-tighter uppercase leading-none">{editingAssignment.title}</p>
                            </div>
                            <div className="flex gap-3 relative z-10 mt-6 sm:mt-0">
                              {editingAssignment.language.map((lang: string) => (
                                <div key={lang} className="bg-background px-6 py-3 rounded-2xl shadow-xl border-2 border-border/50 text-xs font-black uppercase text-primary tracking-widest hover:border-primary/40 transition-colors">
                                  {lang === 'cpp' ? 'C++' : lang.toUpperCase()}
                                </div>
                              ))}
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-6">
                            <div className="bg-foreground/[0.02] p-10 rounded-[2.5rem] border-2 border-border group hover:bg-foreground/[0.04] transition-all">
                              <p className="text-[11px] font-black text-foreground/20 uppercase tracking-[0.4em] mb-4 font-mono">TEST_CASES</p>
                              <div className="flex items-center gap-4">
                                <div className="w-12 h-12 bg-primary/5 rounded-2xl flex items-center justify-center text-primary group-hover:rotate-12 transition-transform">
                                  <BrainCircuit className="w-6 h-6" />
                                </div>
                                <p className="text-3xl font-black text-foreground tracking-tighter">{editingAssignment.test_cases.length.toString().padStart(2, '0')}</p>
                              </div>
                            </div>
                            <div className="bg-foreground/[0.02] p-10 rounded-[2.5rem] border-2 border-border group hover:bg-foreground/[0.04] transition-all">
                              <p className="text-[11px] font-black text-foreground/20 uppercase tracking-[0.4em] mb-4 font-mono">TARGET_CLASSROOM</p>
                              <div className="flex items-center gap-4 overflow-hidden">
                                <div className="w-12 h-12 bg-emerald-500/5 rounded-2xl flex items-center justify-center text-emerald-500 group-hover:rotate-12 transition-transform">
                                  <Archive className="w-6 h-6" />
                                </div>
                                <p className="text-2xl font-black text-foreground tracking-tighter uppercase truncate leading-none">{activeClassroom.name}</p>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="p-10 border-t-2 border-border bg-foreground/[0.02] flex gap-4">
                    {editTaskStep > 1 && (
                      <motion.button
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={() => setEditTaskStep(prev => prev - 1)}
                        className="flex-1 py-5 rounded-[1.75rem] bg-foreground/[0.02] border-2 border-border text-foreground/40 font-black uppercase text-[11px] tracking-[0.3em] hover:bg-foreground/[0.04] transition-all flex items-center justify-center gap-3"
                      >
                        <ChevronLeft className="w-4 h-4" /> Previous Step
                      </motion.button>
                    )}
                    <motion.button
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={editTaskStep === 3 ? handleUpdateTask : () => setEditTaskStep(prev => prev + 1)}
                      disabled={isUpdatingAssignment}
                      className="flex-[2] bg-primary text-white py-5 rounded-[1.75rem] font-black uppercase text-[11px] tracking-[0.3em] hover:bg-primary/90 transition-all shadow-2xl shadow-primary/20 flex items-center justify-center gap-4 disabled:opacity-50"
                    >
                      {isUpdatingAssignment ? <Loader className="w-5 h-5 animate-spin" /> : editTaskStep === 3 ? <CheckCircle2 className="w-5 h-5" /> : <ChevronRight className="w-5 h-5" />}
                      {isUpdatingAssignment ? 'SAVING...' : editTaskStep === 3 ? 'SAVE CHANGES' : 'NEXT STEP'}
                    </motion.button>
                  </div>
                </div>
              </div>,
              document.body
            )
          ]
          }
        </motion.div >
      );
    }

    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="space-y-12 pb-24"
      >
        {/* Welcome Banner */}
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="lg:col-span-3 relative p-10 lg:p-16 rounded-[3rem] overflow-hidden border-2 border-primary/10 bg-gradient-to-br from-primary/[0.08] via-background to-background group transition-all duration-700 shadow-[0_32px_64px_-16px_rgba(0,0,0,0.2)] hover:shadow-primary/5"
          >
            <div className="absolute top-0 right-0 w-[800px] h-[800px] bg-primary/[0.05] rounded-full blur-[160px] -translate-y-1/2 translate-x-1/2 group-hover:scale-110 transition-transform duration-1000" />
            <div className="absolute bottom-0 left-0 w-64 h-64 bg-indigo-500/5 rounded-full translate-y-1/2 -translate-x-1/2 blur-[100px]" />

            <div className="relative z-10">
              <div className="flex flex-wrap items-center gap-4 mb-10">
                <div className="px-4 py-1.5 rounded-full bg-primary/10 border border-primary/20 flex items-center gap-2.5 backdrop-blur-md">
                  <div className="w-2 h-2 bg-primary rounded-full animate-pulse shadow-[0_0_10px_rgba(var(--primary-rgb),0.5)]" />
                  <span className="text-[11px] font-black text-primary uppercase tracking-[0.25em]">Dashboard Active</span>
                </div>
                <div className="px-4 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center gap-2.5 backdrop-blur-md">
                  <div className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse shadow-[0_0_10px_rgba(16,185,129,0.5)]" />
                  <span className="text-[11px] font-black text-emerald-500 uppercase tracking-[0.25em]">Live Stats Online</span>
                </div>
              </div>

              <h1 className="text-6xl lg:text-8xl font-black tracking-tighter mb-8 leading-[0.85] text-foreground">
                <span className="opacity-40 font-bold block mb-2 text-4xl tracking-tight">Welcome back,</span>
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary via-indigo-500 to-primary animate-gradient-x">
                  {user.full_name.split(' ')[0]}
                </span>
              </h1>

              <div className="flex flex-col sm:flex-row gap-8 items-start sm:items-center mt-12">
                <p className="text-foreground/50 font-medium max-w-sm text-lg tracking-tight leading-relaxed">
                  Supervising <span className="text-foreground font-black underline decoration-primary/30 underline-offset-4">{classrooms.length} classrooms</span> with active students.
                </p>
                <div className="h-px w-12 bg-border hidden sm:block" />
                <div className="flex gap-4">
                  <motion.button
                    whileHover={{ scale: 1.05, y: -2 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => setModalType('classroom')}
                    className="px-8 py-4 bg-foreground text-background rounded-2xl font-black uppercase text-[10px] tracking-widest shadow-xl hover:bg-primary hover:text-white transition-all"
                  >
                    Create Classroom
                  </motion.button>
                </div>
              </div>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.1 }}
            className="relative p-10 rounded-[3rem] overflow-hidden border-2 border-border bg-card/40 flex flex-col justify-between group backdrop-blur-3xl hover:bg-card/60 transition-all duration-500 shadow-2xl"
          >
            <div className="absolute top-0 right-0 w-48 h-48 bg-primary/10 blur-[80px] rounded-full pointer-events-none group-hover:bg-primary/20 transition-colors duration-700" />

            <div className="flex justify-between items-center mb-8">
              <motion.div
                animate={{ rotate: [0, 10, -10, 0] }}
                transition={{ duration: 4, repeat: Infinity, repeatDelay: 2 }}
                className="w-14 h-14 bg-primary/10 rounded-[1.5rem] flex items-center justify-center border border-primary/20 shadow-lg shadow-primary/5"
              >
                <Calendar className="w-6 h-6 text-primary" />
              </motion.div>
              <div className="text-right">
                <div className="text-[10px] font-black text-foreground/20 uppercase tracking-[0.3em] mb-1">Standard Time</div>
                <div className="text-xl font-black text-foreground/80 tabular-nums tracking-tighter">
                  {currentTime}
                </div>
              </div>
            </div>

            <div className="mb-8">
              <div className="text-5xl font-black tracking-tighter leading-none text-foreground mb-2">
                {new Date().toLocaleDateString('en-US', { weekday: 'long' })}
              </div>
              <div className="flex items-baseline gap-3">
                <span className="text-sm font-black text-primary uppercase tracking-[0.3em]">
                  {new Date().toLocaleDateString('en-US', { month: 'short' })}
                </span>
                <span className="text-4xl font-black text-foreground/20 leading-none">
                  {new Date().getDate()}
                </span>
                <span className="text-xs font-bold text-foreground/10 tracking-widest">
                  {new Date().getFullYear()}
                </span>
              </div>
            </div>

            <div className="flex gap-1.5">
              {Array.from({ length: 7 }, (_, i) => {
                const d = new Date();
                const dayOfWeek = d.getDay();
                const diff = i - (dayOfWeek === 0 ? 6 : dayOfWeek - 1);
                const day = new Date(d.getFullYear(), d.getMonth(), d.getDate() + diff);
                const isToday = day.toDateString() === d.toDateString();
                return (
                  <div key={i} className={`flex-1 flex flex-col items-center gap-1.5 py-4 rounded-2xl transition-all duration-500 ${isToday ? 'bg-primary text-white shadow-xl shadow-primary/30 scale-105' : 'bg-foreground/[0.03] text-foreground/20 hover:bg-foreground/[0.08]'}`}>
                    <span className={`text-[8px] font-black uppercase tracking-[0.2em] ${isToday ? 'text-white/80' : 'text-foreground/30'}`}>
                      {day.toLocaleDateString('en-US', { weekday: 'narrow' })}
                    </span>
                    <span className={`text-[13px] font-black leading-none ${isToday ? 'text-white' : ''}`}>
                      {day.getDate()}
                    </span>
                  </div>
                );
              })}
            </div>
          </motion.div>
        </div>

        {/* Stats Grid - Platform Overview */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          {[
            { label: 'Total Classrooms', value: stats.total_classrooms, icon: BookOpen, color: 'text-primary', bg: 'bg-primary/10', border: 'border-primary/20' },
            { label: 'Students Enrolled', value: stats.total_students, icon: Users, color: 'text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-emerald-500/20' },
            { label: 'Active Assignments', value: stats.total_assignments, icon: Rocket, color: 'text-amber-400', bg: 'bg-amber-500/10', border: 'border-amber-500/20' },
            { label: 'Student Groups', value: stats.total_batches, icon: Globe, color: 'text-indigo-400', bg: 'bg-indigo-500/10', border: 'border-indigo-500/20' },
          ].map((stat, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 + i * 0.1 }}
              whileHover={{ y: -10, backgroundColor: 'rgba(var(--foreground), 0.03)', borderColor: 'rgba(var(--primary-rgb), 0.1)' }}
              className="p-10 rounded-[3rem] bg-card/20 backdrop-blur-3xl border-2 border-white/10 transition-all group overflow-hidden relative shadow-[0_24px_50px_-20px_rgba(0,0,0,0.1)] hover:shadow-[0_48px_96px_-24px_rgba(0,0,0,0.25)]"
            >
              <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 rounded-full blur-[60px] translate-x-12 -translate-y-12 opacity-0 group-hover:opacity-100 transition-opacity duration-700" />
              <div className={`w-14 h-14 ${stat.bg} ${stat.color} rounded-[1.5rem] flex items-center justify-center mb-8 border border-white/10 group-hover:scale-110 group-hover:rotate-6 transition-all duration-500`}>
                <stat.icon className="w-7 h-7" />
              </div>
              <div className="text-4xl font-black tracking-tighter text-foreground mb-2 group-hover:translate-x-1 transition-transform duration-500">{stat.value}</div>
              <div className="text-[11px] font-black text-foreground/20 uppercase tracking-[0.3em] group-hover:text-foreground/40 transition-colors">{stat.label}</div>
            </motion.div>
          ))}
        </div>

        {/* Quick Actions Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          {quickActions.map((action, index) => (
            <motion.button
              key={index}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.5 + index * 0.1 }}
              whileHover={{ y: -12, scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={action.action}
              className="group relative p-10 rounded-[3rem] bg-card/40 border-2 border-border transition-all duration-700 text-left overflow-hidden shadow-xl hover:shadow-[0_40px_80px_-20px_rgba(0,0,0,0.2)] backdrop-blur-3xl"
            >
              <div className={`absolute -top-12 -right-12 w-48 h-48 ${action.color}/10 rounded-full blur-[80px] opacity-0 group-hover:opacity-100 transition-opacity duration-700`} />
              <div className="flex flex-col gap-10">
                <div className={`w-16 h-16 ${action.color} rounded-[2rem] flex items-center justify-center shadow-2xl group-hover:rotate-12 transition-all duration-700 relative overflow-hidden`}>
                  <div className="absolute inset-0 bg-white/20 opacity-0 group-hover:opacity-100 transition-opacity" />
                  <action.icon className="w-8 h-8 text-white" />
                </div>
                <div>
                  <h3 className="text-2xl font-black text-foreground mb-3 items-center flex gap-3 tracking-tighter group-hover:text-primary transition-colors">
                    {action.title}
                    <ChevronRight className="w-5 h-5 opacity-0 -translate-x-4 group-hover:opacity-100 group-hover:translate-x-0 transition-all font-black" />
                  </h3>
                  <p className="text-sm font-medium text-foreground/40 leading-relaxed max-w-[220px]">
                    {action.description}
                  </p>
                </div>
              </div>
            </motion.button>
          ))}
        </div>

        {/* All Contests Overview */}
        <div className="space-y-10">
          <div className="flex items-center justify-between px-6">
            <div className="flex items-center gap-6">
              <div className="w-16 h-16 rounded-[2rem] bg-orange-500/10 border border-orange-500/20 flex items-center justify-center text-orange-500 shadow-xl shadow-orange-500/5 backdrop-blur-md">
                <Trophy className="w-7 h-7" />
              </div>
              <div>
                <h2 className="text-4xl font-black text-foreground tracking-tighter uppercase leading-none mb-2">Classroom Challenges</h2>
                <div className="flex items-center gap-3">
                  <span className="text-[11px] font-black text-orange-500/60 uppercase tracking-[0.3em]">{allContests.length} Challenges active overall</span>
                </div>
              </div>
            </div>
            <motion.button
              whileHover={{ scale: 1.05, y: -4 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => setShowCreateContestModal(true)}
              className="flex items-center gap-4 bg-orange-500 text-white px-8 py-4 rounded-2xl font-black uppercase text-[11px] tracking-[0.3em] hover:bg-orange-600 transition-all shadow-xl shadow-orange-500/20"
            >
              <Plus className="w-5 h-5" />
              Create Challenge
            </motion.button>
          </div>

          {isFetchingAllContests ? (
            <div className="flex flex-col items-center justify-center py-20 bg-card/20 rounded-[3rem] border-2 border-dashed border-border/50 backdrop-blur-xl">
              <Loader className="w-10 h-10 animate-spin text-orange-500/40 mb-4" />
              <p className="text-[11px] font-black text-foreground/20 uppercase tracking-[0.4em] animate-pulse">Loading Challenges</p>
            </div>
          ) : allContests.length === 0 ? (
            <div className="bg-card/20 rounded-[3.5rem] border-2 border-dashed border-border/50 p-24 text-center backdrop-blur-3xl group">
              <div className="w-24 h-24 bg-orange-500/5 rounded-[2.5rem] flex items-center justify-center mx-auto mb-8 border-2 border-orange-500/10 group-hover:scale-110 transition-transform duration-700">
                <Trophy className="w-10 h-10 text-orange-500/20" />
              </div>
              <h3 className="text-3xl font-black uppercase tracking-tight text-foreground mb-4">No Active Challenges</h3>
              <p className="text-foreground/40 text-lg font-medium mb-10 max-w-sm mx-auto italic opacity-70">Foster healthy competition by creating real-time coding challenges across your classrooms.</p>
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => setShowCreateContestModal(true)}
                className="bg-orange-500/10 text-orange-500 border-2 border-orange-500/20 px-12 py-5 rounded-2xl font-black uppercase text-[11px] tracking-[0.3em] hover:bg-orange-500/20 transition-all shadow-xl"
              >
                Create First Challenge
              </motion.button>
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-8">
              {allContests.map((contest: any, idx: number) => {
                const statusColor = contest.status === 'running'
                  ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20 shadow-[0_0_15px_rgba(16,185,129,0.2)]'
                  : contest.status === 'upcoming'
                    ? 'text-amber-400 bg-amber-500/10 border-amber-500/20 shadow-[0_0_15px_rgba(245,158,11,0.2)]'
                    : 'text-foreground/30 bg-foreground/5 border-border';
                return (
                  <motion.div
                    key={contest.id}
                    initial={{ opacity: 0, y: 30 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.1 }}
                    whileHover={{ y: -8, backgroundColor: 'rgba(249, 115, 22, 0.03)', borderColor: 'rgba(249, 115, 22, 0.2)' }}
                    className="bg-card/40 backdrop-blur-3xl rounded-[3rem] border-2 border-border transition-all duration-700 p-10 cursor-pointer group relative overflow-hidden shadow-xl hover:shadow-[0_48px_96px_-24px_rgba(249,115,22,0.15)]"
                    onClick={() => navigate(`/contest/${contest.id}`)}
                  >
                    <div className="absolute -top-12 -right-12 w-48 h-48 bg-orange-500/5 rounded-full blur-[80px] opacity-0 group-hover:opacity-100 transition-opacity duration-1000" />
                    <div className="relative z-10">
                      <div className="flex items-start justify-between gap-6 mb-8">
                        <div className="space-y-2">
                          <div className="flex items-center gap-3">
                            <span className="text-[10px] font-black text-orange-500 uppercase tracking-[0.4em]">Challenge</span>
                            <div className="w-1.5 h-1.5 rounded-full bg-orange-500/30 animate-pulse" />
                          </div>
                          <h3 className="font-black text-3xl text-foreground group-hover:text-orange-500 transition-colors tracking-tighter leading-none">{contest.title}</h3>
                        </div>
                        <span className={`text-[10px] font-black uppercase tracking-[0.3em] px-4 py-1.5 rounded-full border-2 shrink-0 ${statusColor}`}>
                          {contest.status === 'running' ? '● Live Stats' : contest.status}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-8 text-[11px] font-black uppercase tracking-[0.2em] text-foreground/30">
                        <div className="flex items-center gap-3">
                          <Rocket className="w-4 h-4 text-orange-500/50" />
                          <span>{contest.problem_count} Assignments</span>
                        </div>
                        <div className="flex items-center gap-3">
                          <Users className="w-4 h-4 text-orange-500/50" />
                          <span>{contest.participant_count} Participants</span>
                        </div>
                        <div className="flex items-center gap-3">
                          <Calendar className="w-4 h-4 text-orange-500/50" />
                          <span>Starts: {new Date(contest.start_time).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}
        </div>

        {/* Classrooms Overview */}
        <div className="space-y-12">
          <div className="flex items-center justify-between px-6">
            <div className="flex items-center gap-6">
              <div className="w-16 h-16 rounded-[2rem] bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shadow-xl shadow-primary/5 backdrop-blur-md">
                <BookOpen className="w-7 h-7" />
              </div>
              <div>
                <h2 className="text-4xl font-black text-foreground tracking-tighter uppercase leading-none mb-2">Classrooms Overview</h2>
                <div className="flex items-center gap-3">
                  <span className="text-[11px] font-black text-primary/60 uppercase tracking-[0.3em] font-mono">{classrooms.length} Classrooms Active</span>
                </div>
              </div>
            </div>
          </div>

          {!classrooms || classrooms.length === 0 ? (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="bg-foreground/[0.01] rounded-[4rem] p-32 border-2 border-dashed border-border/60 text-center backdrop-blur-3xl relative overflow-hidden group"
            >
              <div className="absolute inset-0 bg-primary/[0.02] opacity-0 group-hover:opacity-100 transition-opacity duration-1000" />
              <div className="w-32 h-32 bg-foreground/5 rounded-[3rem] flex items-center justify-center mx-auto mb-10 border-2 border-border shadow-inner group-hover:scale-110 transition-transform duration-700">
                <BookOpen className="w-12 h-12 text-foreground/10" />
              </div>
              <h3 className="text-4xl font-black text-foreground mb-6 uppercase tracking-tight">No Classrooms Found</h3>
              <p className="text-foreground/40 mb-12 max-w-md mx-auto text-lg font-medium leading-relaxed italic opacity-80">
                You don't have any classrooms yet. Create a new classroom to get started and manage your students.
              </p>
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => setModalType('classroom')}
                className="bg-primary text-white px-16 py-6 rounded-[2rem] font-black uppercase text-xs tracking-[0.4em] hover:shadow-[0_24px_48px_-12px_rgba(var(--primary-rgb),0.4)] transition-all shadow-xl shadow-primary/20"
              >
                Create Classroom
              </motion.button>
            </motion.div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-12">
              {classrooms.map((classroom, idx) => (
                <motion.div
                  key={classroom.id}
                  initial={{ opacity: 0, y: 40 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.15, duration: 0.7 }}
                  className="bg-card/40 backdrop-blur-3xl rounded-[3.5rem] border-2 border-border hover:bg-card/60 transition-all duration-700 overflow-hidden group flex flex-col relative shadow-[0_40px_100px_-30px_rgba(0,0,0,0.15)] hover:shadow-primary/5"
                >
                  {/* Premium Accent Glow */}
                  <div className="absolute -top-32 -right-32 w-80 h-80 bg-primary/10 rounded-full blur-[120px] opacity-0 group-hover:opacity-100 transition-opacity duration-1000" />

                  <div className="p-12 lg:p-16 space-y-14 relative z-10">
                    <div className="flex items-start justify-between gap-10">
                      <div className="flex items-center gap-10">
                        <div className="w-24 h-24 bg-gradient-to-br from-primary via-indigo-600 to-primary rounded-[2.5rem] flex items-center justify-center text-white shadow-[0_20px_40px_-10px_rgba(var(--primary-rgb),0.4)] group-hover:rotate-6 transition-all duration-700 animate-gradient-xy">
                          <BookOpen className="w-10 h-10" />
                        </div>
                        <div>
                          <div className="flex items-center gap-4 mb-3">
                            <span className="text-[11px] font-black text-primary uppercase tracking-[0.4em] font-mono">CLASS_{classroom.id.toString().padStart(4, '0')}</span>
                            <div className="w-2 h-2 bg-primary/30 rounded-full animate-pulse shadow-[0_0_8px_rgba(var(--primary-rgb),0.5)]" />
                          </div>
                          <h3 className="text-4xl lg:text-5xl font-black text-foreground uppercase tracking-tighter leading-none group-hover:text-primary transition-colors duration-500">
                            {classroom.name}
                          </h3>
                        </div>
                      </div>

                      <motion.button
                        whileHover={{ scale: 1.1, rotate: -5 }}
                        whileTap={{ scale: 0.9 }}
                        onClick={(e) => { e.stopPropagation(); handleDeleteClassroom(classroom.id); }}
                        className="p-5 bg-red-500/5 text-red-500/20 hover:bg-red-500 hover:text-white rounded-2xl opacity-0 group-hover:opacity-100 transition-all duration-500 shadow-xl border border-red-500/10"
                      >
                        <Trash2 className="w-6 h-6" />
                      </motion.button>
                    </div>

                    <div className="grid grid-cols-3 gap-8">
                      {[
                        { label: 'Students', value: classroom.student_count, icon: Users, color: 'text-indigo-400', bg: 'bg-indigo-500/10' },
                        { label: 'Groups', value: classroom.batch_count, icon: Calendar, color: 'text-emerald-400', bg: 'bg-emerald-500/10' },
                        { label: 'Assignments', value: classroom.assignment_count, icon: Rocket, color: 'text-amber-400', bg: 'bg-amber-500/10' }
                      ].map((stat, i) => (
                        <div key={i} className="flex flex-col items-center gap-6 bg-background/40 rounded-[2.5rem] p-8 border border-border group-hover:bg-background/80 transition-all duration-700 shadow-inner group/stat">
                          <div className={`w-14 h-14 ${stat.bg} ${stat.color} rounded-2xl flex items-center justify-center shadow-lg group-hover/stat:scale-110 group-hover/stat:rotate-12 transition-all duration-500`}>
                            <stat.icon className="w-7 h-7" />
                          </div>
                          <div className="text-center">
                            <div className="text-4xl font-black text-foreground tracking-tighter leading-none mb-2">{stat.value.toString().padStart(2, '0')}</div>
                            <div className="text-[10px] font-black text-foreground/20 uppercase tracking-[0.2em]">{stat.label}</div>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-col sm:flex-row items-center justify-between gap-10 pt-12 border-t-2 border-white/[0.03]">
                      <div className="flex -space-x-5">
                        {[...Array(Math.min(5, classroom.student_count))].map((_, i) => (
                          <div key={i} className="w-14 h-14 rounded-2xl border-[4px] border-background bg-card flex items-center justify-center text-[11px] font-black text-foreground/40 shadow-2xl relative z-10 transition-all hover:z-20 hover:-translate-y-3 hover:rotate-3 cursor-default">
                            S{i + 1}
                          </div>
                        ))}
                        {classroom.student_count > 5 && (
                          <div className="w-14 h-14 rounded-2xl border-[4px] border-background bg-primary text-white flex items-center justify-center text-[12px] font-black shadow-[0_12px_24px_-6px_rgba(var(--primary-rgb),0.5)] relative z-10">
                            +{classroom.student_count - 5}
                          </div>
                        )}
                        {classroom.student_count === 0 && (
                          <span className="text-[11px] font-black text-foreground/10 uppercase tracking-[0.3em] font-mono leading-none pl-4 h-14 flex items-center italic">NO_STUDENTS_YET</span>
                        )}
                      </div>

                      <motion.button
                        whileHover={{ scale: 1.05, x: 4 }}
                        whileTap={{ scale: 0.95 }}
                        onClick={() => handleEnterConsole(classroom)}
                        className="group/enter bg-foreground text-background px-12 py-6 rounded-[2rem] font-black uppercase text-[11px] tracking-[0.4em] transition-all flex items-center gap-5 hover:bg-primary hover:text-white active:scale-95 shadow-2xl hover:shadow-[0_32px_64px_-16px_rgba(var(--primary-rgb),0.4)]"
                      >
                        Go to Classroom
                        <ChevronRight className="w-5 h-5 group-hover/enter:translate-x-3 transition-transform duration-500" />
                      </motion.button>
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </div>

        {/* Create Contest Modal */}
        {contestModalPortal}
      </motion.div>
    );
  };

export default Dashboard;