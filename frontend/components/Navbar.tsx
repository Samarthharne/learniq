import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Terminal, Menu, X, Zap, Sun, Moon } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useTheme } from '../src/ThemeContext';

const Navbar: React.FC = () => {
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const { theme, toggleTheme } = useTheme();

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 20);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <motion.nav
      initial={{ y: -20, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      className={`fixed top-0 left-0 right-0 z-[100] transition-all duration-500 ${isScrolled
        ? 'py-4'
        : 'py-8'
        }`}
    >
      <div className="max-w-7xl mx-auto px-6">
        <div className={`relative flex justify-between items-center px-6 py-3 rounded-full transition-all duration-500 ${isScrolled
            ? 'glass shadow-[0_8px_32px_rgba(0,0,0,0.1)] border-white/10'
            : 'bg-transparent border-transparent'
          }`}>
          <Link to="/" className="flex items-center gap-2 group">
            <div className="bg-primary p-2 rounded-lg shadow-[0_0_15px_rgba(var(--primary),0.3)]">
              <Terminal className="w-5 h-5 text-white" />
            </div>
            <span className="text-xl font-black tracking-tighter text-foreground uppercase">
              learn<span className="text-primary">iQ</span>
            </span>
          </Link>

          <div className="hidden md:flex items-center gap-1">
            {[
              { label: 'Platform', href: '#features' },
              { label: 'Solutions', href: '#roles' },
              { label: 'Engineering', href: '#tech' }
            ].map((item) => (
              <a
                key={item.label}
                href={item.href}
                onClick={(e) => {
                  e.preventDefault();
                  const targetId = item.href.substring(1);
                  const el = document.getElementById(targetId);
                  if (el) el.scrollIntoView({ behavior: 'smooth' });
                }}
                className="text-[10px] font-black uppercase tracking-[0.2em] px-4 py-2 rounded-full transition-all text-foreground/50 hover:text-foreground hover:bg-foreground/5"
              >
                {item.label}
              </a>
            ))}
          </div>

          <div className="hidden md:flex items-center gap-4">
            <button
              onClick={toggleTheme}
              className="p-2 rounded-full transition-colors hover:bg-foreground/5 text-foreground/50 hover:text-foreground"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <Link
              to="/login"
              className="text-[10px] font-black uppercase tracking-[0.2em] text-foreground/50 hover:text-foreground transition-colors"
            >
              Log in
            </Link>
            <Link
              to="/signup"
              className="bg-foreground text-background px-6 py-2.5 rounded-full text-[10px] font-black uppercase tracking-[0.2em] transition-all hover:scale-105 active:scale-95 flex items-center gap-2 shadow-xl shadow-foreground/10"
            >
              Get Started <Zap className="w-3 h-3 fill-current" />
            </Link>
          </div>

          {/* Mobile Toggle */}
          <div className="flex items-center gap-4 md:hidden">
            <button onClick={toggleTheme} className="p-2 text-foreground/50"><Sun className="w-4 h-4" /></button>
            <button
              onClick={() => setIsMenuOpen(!isMenuOpen)}
              className="p-2 text-foreground"
            >
              {isMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Menu Overlay */}
      <AnimatePresence>
        {isMenuOpen && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="md:hidden absolute top-24 left-6 right-6 glass p-8 rounded-[2.5rem] flex flex-col gap-6 shadow-2xl border-white/10 z-[200]"
          >
            {[
              { label: 'Platform', href: '#features' },
              { label: 'Solutions', href: '#roles' },
              { label: 'Engineering', href: '#tech' }
            ].map((item) => (
              <a
                key={item.label}
                href={item.href}
                onClick={() => setIsMenuOpen(false)}
                className="text-2xl font-black text-foreground uppercase tracking-tighter"
              >
                {item.label}
              </a>
            ))}
            <hr className="border-border/50" />
            <Link
              to="/signup"
              onClick={() => setIsMenuOpen(false)}
              className="w-full bg-primary text-white py-5 rounded-3xl font-black uppercase tracking-[0.2em] text-[10px] text-center shadow-xl shadow-primary/20"
            >
              Join the future
            </Link>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.nav>
  );
};

export default Navbar;