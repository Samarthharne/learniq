import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Terminal, ArrowLeft, Eye, EyeOff, Lock, Mail, ChevronRight } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { API_ENDPOINTS, apiRequest } from '../src/api';
import { useAuth } from '../src/AuthContext';

const Login: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const { login } = useAuth();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      const data = await apiRequest(API_ENDPOINTS.AUTH.LOGIN, {
        method: 'POST',
        body: JSON.stringify({
          email: email.toLowerCase().trim(),
          password,
        }),
      });

      login(data.token, data.user);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Login failed');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen hero-mesh flex items-center justify-center px-4 relative overflow-hidden">
      {/* Background Decorative Elements */}
      <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-primary/10 rounded-full blur-[120px] pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-blue-500/10 rounded-full blur-[120px] pointer-events-none" />

      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.5 }}
        className="w-full max-w-md relative z-10"
      >
        <Link
          to="/"
          className="absolute -top-16 left-0 inline-flex items-center gap-2 text-foreground/50 hover:text-primary transition-all duration-300 group"
        >
          <div className="w-8 h-8 rounded-full bg-card border border-border flex items-center justify-center group-hover:border-primary/50 group-hover:bg-primary/5 shadow-sm">
            <ArrowLeft className="w-4 h-4" />
          </div>
          <span className="text-sm font-medium">Return to Gateway</span>
        </Link>

        <div className="text-center mb-8">
          <motion.div
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.1 }}
            className="flex items-center justify-center gap-3 mb-6"
          >
            <div className="relative group">
              <div className="absolute -inset-2 bg-primary/20 rounded-2xl blur-xl group-hover:bg-primary/30 transition-all duration-500" />
              <div className="relative bg-primary p-3 rounded-2xl shadow-2xl transform transition-transform group-hover:scale-110 duration-500">
                <Terminal className="w-8 h-8 text-white" />
              </div>
            </div>
            <div className="text-left">
              <span className="text-4xl font-black tracking-tight text-foreground">
                learn<span className="text-primary italic">iQ</span>
              </span>
              <div className="text-[10px] text-primary font-bold uppercase tracking-[0.2em] leading-none mt-1">
                Neural Learning Hub
              </div>
            </div>
          </motion.div>

          <motion.h1
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.2 }}
            className="text-3xl font-bold text-gradient-primary mb-2"
          >
            Authentication Required
          </motion.h1>
          <motion.p
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.3 }}
            className="text-foreground/60 text-sm"
          >
            Access your personalized learning environment
          </motion.p>
        </div>

        <motion.div
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.4 }}
          className="glass-card p-1"
        >
          <div className="bg-card/50 backdrop-blur-sm rounded-[22px] p-8">
            <AnimatePresence mode="wait">
              {error && (
                <motion.div
                  initial={{ height: 0, opacity: 0, marginBottom: 0 }}
                  animate={{ height: 'auto', opacity: 1, marginBottom: 24 }}
                  exit={{ height: 0, opacity: 0, marginBottom: 0 }}
                  className="overflow-hidden"
                >
                  <div className="p-4 bg-destructive/10 border border-destructive/20 rounded-2xl text-destructive text-sm font-medium flex items-center gap-3">
                    <div className="w-1.5 h-1.5 rounded-full bg-destructive animate-pulse" />
                    {error}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="space-y-2">
                <label htmlFor="email" className="text-xs font-bold text-foreground/40 uppercase tracking-widest ml-1">
                  Identificator (Email)
                </label>
                <div className="relative group">
                  <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-foreground/20 group-focus-within:text-primary transition-colors" />
                  <input
                    type="email"
                    id="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      setError('');
                    }}
                    className="w-full pl-12 pr-4 py-4 bg-foreground/[0.03] border-2 border-border rounded-2xl text-foreground placeholder-foreground/20 focus:border-primary/50 focus:ring-4 focus:ring-primary/5 transition-all duration-300 outline-none"
                    placeholder="name@nexus.edu"
                    required
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between items-center ml-1">
                  <label htmlFor="password" className="text-xs font-bold text-foreground/40 uppercase tracking-widest">
                    Access Key
                  </label>
                  <a
                    href="#"
                    onClick={(e) => {
                      e.preventDefault();
                      setError('System bypass unavailable. Contact administrator.');
                    }}
                    className="text-[10px] text-primary hover:underline font-bold uppercase tracking-tighter"
                  >
                    Forgot Key?
                  </a>
                </div>
                <div className="relative group">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-foreground/20 group-focus-within:text-primary transition-colors" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    id="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full pl-12 pr-12 py-4 bg-foreground/[0.03] border-2 border-border rounded-2xl text-foreground placeholder-foreground/20 focus:border-primary/50 focus:ring-4 focus:ring-primary/5 transition-all duration-300 outline-none"
                    placeholder="••••••••••••"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-foreground/20 hover:text-foreground transition-colors p-1"
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2 px-1">
                <input
                  type="checkbox"
                  id="remember"
                  className="w-4 h-4 rounded border-2 border-border bg-background text-primary focus:ring-primary/20 accent-primary"
                />
                <label htmlFor="remember" className="text-xs text-foreground/50 font-medium cursor-pointer select-none">
                  Maintain persistent sector session
                </label>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full group relative overflow-hidden bg-primary text-white py-4 px-6 rounded-2xl font-bold text-lg transition-all duration-300 shadow-[0_10px_30px_-10px_rgba(139,92,246,0.5)] hover:shadow-[0_15px_35px_-10px_rgba(139,92,246,0.6)] hover:scale-[1.01] active:scale-[0.98] disabled:opacity-70 disabled:grayscale disabled:scale-100"
              >
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000" />
                <div className="relative flex items-center justify-center gap-2">
                  {isLoading ? (
                    <div className="w-6 h-6 border-3 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : (
                    <>
                      <span>Initialize Access</span>
                      <ChevronRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                    </>
                  )}
                </div>
              </button>
            </form>

            <div className="mt-8 pt-6 border-t border-border/50 text-center">
              <p className="text-sm text-foreground/40">
                New to the platform?{' '}
                <Link to="/signup" className="text-primary hover:text-primary-foreground hover:bg-primary px-2 py-1 rounded-lg font-bold transition-all duration-300">
                  Register Account
                </Link>
              </p>
            </div>
          </div>
        </motion.div>

        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.8 }}
          className="mt-8 text-center text-[10px] text-foreground/20 uppercase tracking-[0.3em] font-bold"
        >
          Secure Core v2.4.0 • Encrypted Connection
        </motion.p>
      </motion.div>
    </div>
  );
};

export default Login;