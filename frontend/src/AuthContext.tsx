import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { authUtils, apiRequest, API_ENDPOINTS } from '../src/api';
import { socketService } from './socket';

interface User {
  id: number;
  email: string;
  full_name: string;
  role: 'student' | 'teacher';
  avatar_url?: string;
  created_at: string;
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  login: (token: string, user: User) => void;
  logout: () => void;
  isAuthenticated: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

interface AuthProviderProps {
  children: ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Check for existing auth data on app load and validate token
    const storedToken = authUtils.getToken();
    const storedUser = authUtils.getUser();

    if (storedToken && storedUser) {
      // Optimistically set user for fast render, then validate
      setToken(storedToken);
      setUser(storedUser);
      socketService.connect(storedUser.id, storedUser.role);

      // Validate token with backend
      apiRequest(API_ENDPOINTS.AUTH.ME)
        .then((data) => {
          // Update user data from server (role, name could have changed)
          setUser(data.user);
          authUtils.setAuthData(storedToken, data.user);
        })
        .catch(() => {
          // Token is invalid/expired — log out
          authUtils.clearAuthData();
          setToken(null);
          setUser(null);
          socketService.disconnect();
        })
        .finally(() => {
          setIsLoading(false);
        });
    } else {
      setIsLoading(false);
    }
  }, []);

  const login = (newToken: string, newUser: User) => {
    authUtils.setAuthData(newToken, newUser);
    setToken(newToken);
    setUser(newUser);
    socketService.connect(newUser.id, newUser.role);
  };

  const logout = () => {
    authUtils.clearAuthData();
    setToken(null);
    setUser(null);
    socketService.disconnect();
  };

  const value: AuthContextType = {
    user,
    token,
    isLoading,
    login,
    logout,
    isAuthenticated: !!user && !!token,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};