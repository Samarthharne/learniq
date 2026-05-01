
import React from 'react';
import { BrowserRouter as Router, Routes, Route, Link } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from './src/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import Navbar from './components/Navbar';
import Hero from './components/Hero';
import Features from './components/Features';
import TechStack from './components/TechStack';
import UserRoles from './components/UserRoles';
import TechnicalTrust from './components/TechnicalTrust';
import Footer from './components/Footer';
import GeminiAssistant from './components/GeminiAssistant';
import Login from './components/Login';
import Signup from './components/Signup';
import Dashboard from './components/Dashboard';
import SolveAssignment from './components/SolveAssignment';
import ContestPage from './components/ContestPage';
import TestPanel from './components/TestPanel';

// ── Error Boundary ──────────────────────────────────────────────
class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center min-h-screen bg-background text-foreground text-center p-6">
          <div className="p-4 rounded-full bg-red-500/10 text-red-500 mb-6">
            <svg className="w-12 h-12" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 17c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <h1 className="text-4xl font-black mb-4 tracking-tighter uppercase">Something went wrong</h1>
          <p className="text-foreground/60 mb-8 max-w-md font-medium">An unexpected error occurred in Learn IQ. Our engineers are already on it.</p>
          <button
            className="px-10 py-4 bg-primary text-white rounded-2xl font-black uppercase tracking-widest hover:brightness-110 active:scale-95 transition-all shadow-xl shadow-primary/20"
            onClick={() => { this.setState({ hasError: false }); window.location.href = '/'; }}
          >
            Reset Application
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

// ── 404 Page ────────────────────────────────────────────────────
const NotFound: React.FC = () => (
  <div className="flex flex-col items-center justify-center min-h-screen bg-background text-foreground text-center p-6">
    <h1 className="text-[12rem] font-black leading-none text-primary/10 select-none absolute">404</h1>
    <div className="relative z-10">
      <h2 className="text-5xl font-black mb-4 tracking-tighter uppercase italic">Lost in space?</h2>
      <p className="text-foreground/60 mb-10 max-w-md font-medium text-lg">The page you're looking for doesn't exist or has been moved to another dimension.</p>
      <Link
        to="/"
        className="inline-block px-12 py-5 bg-primary text-white rounded-2xl font-black uppercase tracking-widest hover:brightness-110 active:scale-95 transition-all shadow-2xl shadow-primary/30"
      >
        Return Home
      </Link>
    </div>
  </div>
);

const Home: React.FC = () => (
  <main className="flex-grow">
    <Hero />
    <Features />
    <TechStack />
    <UserRoles />
    <TechnicalTrust />
  </main>
);

import { ThemeProvider } from './src/ThemeContext';

const App: React.FC = () => {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <Router>
            <div className="flex flex-col min-h-screen bg-background text-foreground transition-colors duration-300">
              <Toaster position="bottom-right" />
              <Routes>
                <Route
                  path="/"
                  element={
                    <ProtectedRoute requireAuth={false}>
                      <Navbar />
                      <Home />
                      <Footer />
                      <GeminiAssistant />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/login"
                  element={
                    <ProtectedRoute requireAuth={false}>
                      <Login />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/signup"
                  element={
                    <ProtectedRoute requireAuth={false}>
                      <Signup />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/dashboard/*"
                  element={
                    <ProtectedRoute requireAuth={true}>
                      <Dashboard />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/solve/:id"
                  element={
                    <ProtectedRoute requireAuth={true}>
                      <SolveAssignment />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/contest/:id"
                  element={
                    <ProtectedRoute requireAuth={true}>
                      <ContestPage />
                    </ProtectedRoute>
                  }
                />
                <Route path="/tests" element={<TestPanel />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </div>
          </Router>
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
};

export default App;
