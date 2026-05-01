import React from 'react';
import { motion } from 'framer-motion';
import {
    Terminal,
    LayoutDashboard,
    BookOpen,
    Users,
    Settings,
    LogOut,
    Sparkles,
    Search,
    Plus,
    Activity,
    Shield,
    Bot
} from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';

interface SidebarProps {
    user: any;
    onLogout: () => void;
    onJoinClassroom?: () => void;
    onCreateClassroom?: () => void;
}

const Sidebar: React.FC<SidebarProps> = ({ user, onLogout, onJoinClassroom, onCreateClassroom }) => {
    const location = useLocation();

    const menuItems = [
        { icon: LayoutDashboard, label: 'Dashboard', path: '/dashboard', color: 'text-indigo-400' },
        { icon: BookOpen, label: 'Classrooms', path: '/dashboard', color: 'text-purple-400' },
    ];

    if (user.role === 'teacher') {
        menuItems.push({ icon: Users, label: 'Students', path: '/dashboard', color: 'text-sky-400' });
    }

    menuItems.push(
        { icon: Bot, label: 'AI Assistant', path: '/dashboard', color: 'text-pink-400' },
        { icon: Activity, label: 'Analytics', path: '/dashboard', color: 'text-emerald-400' }
    );

    return (
        <motion.aside
            initial={{ x: -100, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            className="hidden lg:flex flex-col w-80 bg-card/30 backdrop-blur-3xl border-2 border-white/15 m-4 rounded-[2.5rem] h-[calc(100dvh-2rem)] sticky top-4 z-50 overflow-hidden shadow-[0_32px_64px_-16px_rgba(0,0,0,0.2)]"
        >
            {/* Background Glow */}
            <div className="absolute top-[-10%] left-[-10%] w-[120%] h-[40%] bg-primary/10 blur-[120px] rounded-full pointer-events-none" />
            <div className="absolute bottom-[-10%] right-[-10%] w-[120%] h-[40%] bg-indigo-500/5 blur-[120px] rounded-full pointer-events-none" />

            <div className="p-10 pb-6 relative">
                <Link to="/" className="flex items-center gap-4 group">
                    <div className="w-12 h-12 bg-gradient-to-br from-primary via-primary/80 to-indigo-600 rounded-2xl flex items-center justify-center shadow-2xl shadow-primary/30 group-hover:shadow-primary/50 group-hover:scale-105 transition-all duration-500 overflow-hidden relative">
                        <div className="absolute inset-0 bg-white/20 opacity-0 group-hover:opacity-100 transition-opacity" />
                        <Terminal className="w-6 h-6 text-white" />
                    </div>
                    <div className="flex flex-col">
                        <span className="text-2xl font-black text-foreground tracking-tighter transition-all group-hover:translate-x-1 flex items-center gap-1">
                            learn<span className="text-primary italic">iQ</span>
                        </span>
                    </div>
                </Link>
            </div>

            <div className="flex-1 px-6 py-6 space-y-10 overflow-y-auto custom-scrollbar relative">
                {/* Search */}
                <div className="px-1">
                    <div className="relative group/search">
                        <div className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 flex items-center justify-center">
                            <Search className="w-4 h-4 text-foreground/40 group-focus-within/search:text-primary transition-colors" />
                        </div>
                        <input
                            type="text"
                            placeholder="Explore systems..."
                            className="w-full bg-foreground/[0.03] border-2 border-white/10 rounded-2xl py-3.5 pl-12 pr-4 text-[12px] font-bold text-foreground placeholder:text-foreground/20 focus:outline-none focus:border-primary/50 focus:bg-background/80 focus:ring-4 focus:ring-primary/5 transition-all shadow-inner"
                        />
                        <div className="absolute right-4 top-1/2 -translate-y-1/2 px-2 py-1 rounded-lg bg-foreground/5 border-2 border-white/10 text-[10px] font-black text-foreground/20">
                            ⌘K
                        </div>
                    </div>
                </div>

                {/* Navigation */}
                <div className="space-y-2">
                    <div className="px-6 text-[10px] font-black text-foreground/20 uppercase tracking-[0.3em] mb-4">Navigation</div>
                    {menuItems.map((item) => {
                        const isActive = location.pathname === item.path && item.label === 'Dashboard';
                        const isImplemented = ['Dashboard', 'Classrooms'].includes(item.label);

                        const handleClick = (e: React.MouseEvent) => {
                            if (!isImplemented) {
                                e.preventDefault();
                                import('react-hot-toast').then(({ toast }) => {
                                    toast.success(`${item.label} module is initialization...`, {
                                        icon: '🛰️',
                                        style: {
                                            borderRadius: '1rem',
                                            background: '#1a1a1a',
                                            color: '#fff',
                                            border: '1px solid rgba(255,255,255,0.1)'
                                        }
                                    });
                                });
                            }
                        };

                        return (
                            <Link
                                key={item.label}
                                to={item.path}
                                onClick={handleClick}
                                className={`flex items-center gap-4 px-6 py-4 rounded-[1.5rem] transition-all group relative overflow-hidden ${isActive
                                    ? 'bg-primary/[0.08] text-primary border border-primary/20 shadow-xl shadow-primary/5'
                                    : 'text-foreground/40 hover:text-foreground hover:bg-foreground/[0.03]'
                                    }`}
                            >
                                <item.icon className={`w-5 h-5 transition-all duration-500 ${isActive ? 'text-primary scale-110 drop-shadow-[0_0_12px_rgba(var(--primary-rgb),0.5)]' : 'text-foreground/20 group-hover:text-foreground/60 group-hover:scale-110'}`} />
                                <span className={`font-bold text-[14px] tracking-tight transition-colors duration-300 ${isActive ? 'text-primary font-black' : ''}`}>{item.label}</span>

                                {isActive && (
                                    <>
                                        <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1.5 h-10 bg-primary rounded-r-full shadow-[4px_0_20px_rgba(var(--primary-rgb),0.6)]" />
                                        <motion.div
                                            layoutId="sidebar-glow"
                                            className="absolute inset-0 bg-gradient-to-r from-primary/5 to-transparent pointer-events-none"
                                            initial={{ opacity: 0 }}
                                            animate={{ opacity: 1 }}
                                        />
                                    </>
                                )}
                            </Link>
                        );
                    })}
                </div>

                {/* Quick Actions */}
                <div className="px-1 space-y-4">
                    <div className="px-5 text-[10px] font-black text-foreground/20 uppercase tracking-[0.3em] mb-4">Quick Actions</div>
                    <motion.button
                        whileHover={{ y: -4, scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={user.role === 'student' ? onJoinClassroom : onCreateClassroom}
                        className="w-full flex items-center justify-center gap-3 px-6 py-5 rounded-[1.5rem] bg-primary text-white font-black text-[11px] uppercase tracking-[0.2em] shadow-[0_20px_40px_-10px_rgba(var(--primary-rgb),0.4)] hover:shadow-[0_25px_50px_-12px_rgba(var(--primary-rgb),0.5)] transition-all border border-white/20 group overflow-hidden relative"
                    >
                        <div className="absolute inset-0 bg-white/20 opacity-0 group-hover:opacity-100 transition-opacity" />
                        <Plus className="w-5 h-5 group-hover:rotate-90 transition-transform duration-500" />
                        {user.role === 'student' ? 'Join Classroom' : 'Create Class'}
                    </motion.button>
                </div>
            </div>

            {/* Bottom Section */}
            <div className="p-8 border-t-2 border-white/10 bg-foreground/[0.02] space-y-6 relative">
                {/* User Card */}
                <div className="p-4 rounded-[1.5rem] bg-card/50 border-2 border-white/15 transition-all group overflow-hidden relative shadow-lg">
                    <div className="absolute inset-0 bg-primary/10 opacity-0 group-hover:opacity-100 transition-opacity" />
                    <div className="flex items-center gap-4 relative z-10">
                        <div className="relative">
                            <img
                                src={`https://ui-avatars.com/api/?name=${encodeURIComponent(user.full_name)}&background=6366f1&color=ffffff`}
                                alt="Avatar"
                                className="w-12 h-12 rounded-2xl border border-white/20 bg-card shadow-xl group-hover:scale-105 transition-transform"
                            />
                            <div className="absolute -bottom-1 -right-1 w-4 h-4 bg-emerald-500 border-2 border-background rounded-full shadow-lg" />
                        </div>
                        <div className="flex-1 min-w-0">
                            <div className="text-[14px] font-black text-foreground truncate uppercase tracking-tight leading-none mb-1">{user.full_name}</div>
                            <div className="flex items-center gap-2">
                                <Shield className="w-3.5 h-3.5 text-primary/80" />
                                <span className="text-[9px] font-black text-foreground/40 uppercase tracking-[0.2em]">{user.role} Control</span>
                            </div>
                        </div>
                        <motion.button
                            onClick={(e) => { e.preventDefault(); onLogout(); }}
                            whileHover={{ scale: 1.2, rotate: 15 }}
                            whileTap={{ scale: 0.9 }}
                            className="p-2.5 text-foreground/20 hover:text-red-500 hover:bg-red-500/10 rounded-xl transition-all"
                        >
                            <LogOut className="w-5 h-5" />
                        </motion.button>
                    </div>
                </div>

            </div>
        </motion.aside>
    );
};

export default Sidebar;

