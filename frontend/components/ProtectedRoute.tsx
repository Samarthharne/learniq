import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../src/AuthContext';
import { Terminal } from 'lucide-react';
import { motion } from 'framer-motion';

interface ProtectedRouteProps {
  children: React.ReactNode;
  requireAuth?: boolean;
  redirectTo?: string;
}

const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  children,
  requireAuth = true,
  redirectTo = '/login'
}) => {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background hero-mesh flex items-center justify-center relative overflow-hidden">
        {/* Background Decorative Elements */}
        <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-primary/10 rounded-full blur-[120px] pointer-events-none opacity-50" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-blue-500/10 rounded-full blur-[120px] pointer-events-none opacity-50" />

        <div className="relative z-10 flex flex-col items-center">
          <motion.div
            animate={{
              scale: [1, 1.1, 1],
              opacity: [0.5, 1, 0.5],
            }}
            transition={{
              duration: 2,
              repeat: Infinity,
              ease: "easeInOut"
            }}
            className="mb-8"
          >
            <div className="bg-primary p-4 rounded-[2rem] shadow-[0_0_50px_rgba(139,92,246,0.3)]">
              <Terminal className="w-12 h-12 text-white" />
            </div>
          </motion.div>

          <div className="space-y-2 text-center">
            <h3 className="text-xl font-bold tracking-tight text-foreground/80 lowercase">
              Synchronizing<span className="text-primary italic">.</span><span className="animate-pulse">.</span><span className="animate-pulse delay-100">.</span>
            </h3>
            <p className="text-xs font-bold text-foreground/30 uppercase tracking-[0.3em]">
              Establishing Secure Link
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (requireAuth && !isAuthenticated) {
    return <Navigate to={redirectTo} replace />;
  }

  if (!requireAuth && isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  return <>{children}</>;
};

export default ProtectedRoute;