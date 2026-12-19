import React, { createContext, useContext, useState, useEffect } from 'react';
import { User, Role } from '../types';
import { apiRequest } from '../api/client';
import { languageAtLogin } from '../i18n';

interface AuthContextType {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<User>;
  demoLogin: (roleOrBadge: Role | string) => Promise<User>;
  citizenSendOtp: (mobileNumber: string) => Promise<{ success: boolean; message: string; demo_otp?: string; demo_mode?: boolean; demo_hint?: string }>;
  citizenVerifyOtp: (mobileNumber: string, otp: string) => Promise<User>;
  logout: () => Promise<void>;
  hasRole: (allowed: Role | Role[]) => boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

/** Applies the language of the profile, or saves the one in use if it is newer. */
function syncLanguage(profile: User) {
  const toSave = languageAtLogin(profile.language);
  if (toSave) {
    apiRequest('/auth/me/language', { method: 'PUT', body: JSON.stringify({ language: toSave }) })
      .catch(() => { /* the choice still holds in this browser */ });
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(localStorage.getItem('threatshield_token'));
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    async function loadUser() {
      const savedToken = localStorage.getItem('threatshield_token');
      if (!savedToken) {
        setIsLoading(false);
        return;
      }
      try {
        const profile = await apiRequest<User>('/auth/me');
        syncLanguage(profile);
        setUser(profile);
      } catch {
        localStorage.removeItem('threatshield_token');
        setToken(null);
        setUser(null);
      } finally {
        setIsLoading(false);
      }
    }
    loadUser();
  }, []);

  const login = async (email: string, password: string): Promise<User> => {
    setIsLoading(true);
    try {
      const data = await apiRequest<{ access_token: string; user: User }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      localStorage.setItem('threatshield_token', data.access_token);
      localStorage.setItem('token', data.access_token);
      setToken(data.access_token);
      syncLanguage(data.user);
      setUser(data.user);
      return data.user;
    } finally {
      setIsLoading(false);
    }
  };

  const demoLogin = async (role: Role | string): Promise<User> => {
    setIsLoading(true);
    try {
      const data = await apiRequest<{ access_token: string; user: User }>('/auth/demo-login', {
        method: 'POST',
        body: JSON.stringify({ role }),
      });
      localStorage.setItem('threatshield_token', data.access_token);
      localStorage.setItem('token', data.access_token);
      setToken(data.access_token);
      syncLanguage(data.user);
      setUser(data.user);
      return data.user;
    } finally {
      setIsLoading(false);
    }
  };

  const citizenSendOtp = async (mobileNumber: string): Promise<{ success: boolean; message: string; demo_otp?: string; demo_mode?: boolean; demo_hint?: string }> => {
    return apiRequest<{ success: boolean; message: string; demo_otp?: string; demo_mode?: boolean; demo_hint?: string }>('/auth/citizen/send-otp', {
      method: 'POST',
      body: JSON.stringify({ mobile_number: mobileNumber }),
    });
  };

  const citizenVerifyOtp = async (mobileNumber: string, otp: string): Promise<User> => {
    setIsLoading(true);
    try {
      const data = await apiRequest<{ access_token: string; user: User }>('/auth/citizen/verify-otp', {
        method: 'POST',
        body: JSON.stringify({ mobile_number: mobileNumber, otp }),
      });
      localStorage.setItem('threatshield_token', data.access_token);
      localStorage.setItem('token', data.access_token);
      setToken(data.access_token);
      syncLanguage(data.user);
      setUser(data.user);
      return data.user;
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network errors on logout
    } finally {
      localStorage.removeItem('threatshield_token');
      localStorage.removeItem('token');
      setToken(null);
      setUser(null);
    }
  };

  const hasRole = (allowed: Role | Role[]): boolean => {
    if (!user) return false;
    if (user.role === 'admin') return true;
    if (Array.isArray(allowed)) {
      return allowed.includes(user.role);
    }
    return user.role === allowed;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: !!user,
        isLoading,
        login,
        demoLogin,
        citizenSendOtp,
        citizenVerifyOtp,
        logout,
        hasRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
