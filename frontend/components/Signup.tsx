import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Terminal, ArrowLeft, Eye, EyeOff, RefreshCw, User, GraduationCap, Mail, Lock, ChevronRight, UserPlus } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { API_ENDPOINTS, apiRequest } from '../src/api';
import { useAuth } from '../src/AuthContext';

const Signup: React.FC = () => {
  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    password: '',
    confirmPassword: '',
    role: 'student'
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
    setError('');
  };

  const generatePassword = () => {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*';
    const array = new Uint32Array(16);
    crypto.getRandomValues(array);
    let result = '';
    for (let i = 0; i < 16; i++) {
      result += chars.charAt(array[i] % chars.length);
    }
    setFormData({
      ...formData,
      password: result,
      confirmPassword: result
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    if (formData.password !== formData.confirmPassword) {
      setError('Passwords do not match');
      setIsLoading(false);
      return;
    }

    if (formData.password.length < 8) {
      setError('Minimum 8 characters required');
      setIsLoading(false);
      return;
    }

    try {
      const data = await apiRequest(API_ENDPOINTS.AUTH.REGISTER, {
        method: 'POST',
        body: JSON.stringify({
          email: formData.email.toLowerCase().trim(),
          password: formData.password,
          full_name: formData.fullName.trim(),
          role: formData.role === 'educator' ? 'teacher' : formData.role
        }),
      });

      login(data.token, data.user);
      navigate('/dashboard');
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Registration failed');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen hero-mesh flex items-center justify-center px-4 py-12 relative overflow-hidden">
      {/* Background Decorative Elements */}
      <div className="absolute top-[-10%] right-[-10%] w-[40%] h-[40%] bg-primary/10 rounded-full blur-[120px] pointer-events-none" />
      <div className="absolute bottom-[-10%] left-[-10%] w-[40%] h-[40%] bg-indigo-500/10 rounded-full blur-[120px] pointer-events-none" />

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="w-full max-w-xl relative z-10"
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
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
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
            initial={{ y: 10, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.2 }}
            className="text-3xl font-bold text-gradient-primary mb-2"
          >
            Initialize Connection
          </motion.h1>
          <motion.p
            initial={{ y: 10, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.3 }}
            className="text-foreground/60 text-sm"
          >
            Begin your journey into the coding stratosphere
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

            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="space-y-2">
                  <label htmlFor="fullName" className="text-xs font-bold text-foreground/40 uppercase tracking-widest ml-1">
                    Full Name
                  </label>
                  <div className="relative group">
                    <User className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-foreground/20 group-focus-within:text-primary transition-colors" />
                    <input
                      type="text"
                      id="fullName"
                      name="fullName"
                      value={formData.fullName}
                      onChange={handleChange}
                      className="w-full pl-12 pr-4 py-3.5 bg-foreground/[0.03] border-2 border-border rounded-2xl text-foreground placeholder-foreground/20 focus:border-primary/50 focus:ring-4 focus:ring-primary/5 transition-all duration-300 outline-none"
                      placeholder="Identified Name"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label htmlFor="email" className="text-xs font-bold text-foreground/40 uppercase tracking-widest ml-1">
                    Neural Link (Email)
                  </label>
                  <div className="relative group">
                    <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-foreground/20 group-focus-within:text-primary transition-colors" />
                    <input
                      type="email"
                      id="email"
                      name="email"
                      value={formData.email}
                      onChange={handleChange}
                      className="w-full pl-12 pr-4 py-3.5 bg-foreground/[0.03] border-2 border-border rounded-2xl text-foreground placeholder-foreground/20 focus:border-primary/50 focus:ring-4 focus:ring-primary/5 transition-all duration-300 outline-none"
                      placeholder="name@nexus.edu"
                      required
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <label className="text-xs font-bold text-foreground/40 uppercase tracking-widest ml-1">
                  Operating Protocol (Role)
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {[
                    { id: 'student', label: 'Learner', desc: 'Initialize learning modules', icon: User },
                    { id: 'educator', label: 'Architect', desc: 'Design learning paths', icon: GraduationCap },
                  ].map((role) => (
                    <label
                      key={role.id}
                      className={`relative flex flex-col p-4 border-2 rounded-2xl cursor-pointer transition-all duration-300 group ${formData.role === role.id
                          ? 'bg-primary/5 border-primary shadow-[0_0_20px_rgba(139,92,246,0.1)]'
                          : 'bg-foreground/[0.02] border-border hover:border-foreground/20 hover:bg-foreground/[0.04]'
                        }`}
                    >
                      <input
                        type="radio"
                        name="role"
                        value={role.id}
                        checked={formData.role === role.id}
                        onChange={handleChange}
                        className="sr-only"
                      />
                      <div className="flex items-center justify-between mb-2">
                        <div className={`p-2 rounded-xl transition-colors duration-300 ${formData.role === role.id ? 'bg-primary text-white shadow-lg shadow-primary/20' : 'bg-foreground/5 text-foreground/40 group-hover:bg-foreground/10'
                          }`}>
                          <role.icon className="w-5 h-5" />
                        </div>
                        <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all duration-300 ${formData.role === role.id ? 'border-primary bg-primary' : 'border-border bg-background'
                          }`}>
                          {formData.role === role.id && <div className="w-2 h-2 rounded-full bg-white" />}
                        </div>
                      </div>
                      <div className={`font-bold transition-colors duration-300 ${formData.role === role.id ? 'text-primary' : 'text-foreground'}`}>
                        {role.label}
                      </div>
                      <div className="text-[10px] text-foreground/40 font-medium uppercase tracking-tighter mt-0.5">
                        {role.desc}
                      </div>
                    </label>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="space-y-2">
                  <div className="flex justify-between items-center ml-1">
                    <label htmlFor="password" className="text-xs font-bold text-foreground/40 uppercase tracking-widest">
                      Access Key
                    </label>
                    <button
                      type="button"
                      onClick={generatePassword}
                      className="text-[10px] text-primary hover:underline font-bold uppercase tracking-tighter flex items-center gap-1"
                    >
                      <RefreshCw className="w-2.5 h-2.5" />
                      Auto-Gen
                    </button>
                  </div>
                  <div className="relative group">
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-foreground/20 group-focus-within:text-primary transition-colors" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      id="password"
                      name="password"
                      value={formData.password}
                      onChange={handleChange}
                      className="w-full pl-12 pr-12 py-3.5 bg-foreground/[0.03] border-2 border-border rounded-2xl text-foreground placeholder-foreground/20 focus:border-primary/50 focus:ring-4 focus:ring-primary/5 transition-all duration-300 outline-none"
                      placeholder="••••••••"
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

                <div className="space-y-2">
                  <label htmlFor="confirmPassword" className="text-xs font-bold text-foreground/40 uppercase tracking-widest ml-1">
                    Verify Link
                  </label>
                  <div className="relative group">
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-foreground/20 group-focus-within:text-primary transition-colors" />
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      id="confirmPassword"
                      name="confirmPassword"
                      value={formData.confirmPassword}
                      onChange={handleChange}
                      className="w-full pl-12 pr-12 py-3.5 bg-foreground/[0.03] border-2 border-border rounded-2xl text-foreground placeholder-foreground/20 focus:border-primary/50 focus:ring-4 focus:ring-primary/5 transition-all duration-300 outline-none"
                      placeholder="••••••••"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-foreground/20 hover:text-foreground transition-colors p-1"
                    >
                      {showConfirmPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  </div>
                </div>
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
                      <UserPlus className="w-5 h-5" />
                      <span>Create Connection</span>
                    </>
                  )}
                </div>
              </button>
            </form>

            <div className="mt-8 pt-6 border-t border-border/50 text-center">
              <p className="text-sm text-foreground/40 font-medium">
                Already part of the network?{' '}
                <Link to="/login" className="text-primary hover:text-primary-foreground hover:bg-primary px-3 py-1.5 rounded-xl font-bold transition-all duration-300">
                  Secure Sign In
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
          Secure Core v2.4.0 • Zero Knowledge Protocol
        </motion.p>
      </motion.div>
    </div>
  );
};

export default Signup;