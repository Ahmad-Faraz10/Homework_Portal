import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { apiGet, apiPost, clearSession, getStoredUser, getToken, setSession } from '../services/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => getStoredUser());
  const [session, setAcademicSession] = useState(null);
  const [loading, setLoading] = useState(Boolean(getToken()));

  const loadMe = useCallback(async () => {
    if (!getToken()) {
      setUser(null);
      setLoading(false);
      return null;
    }
    try {
      const data = await apiGet('/auth/me');
      setUser(data.user);
      setAcademicSession(data.academicSession || null);
      return data.user;
    } catch (error) {
      if (error.status === 401) {
        clearSession();
        setUser(null);
      }
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMe();
  }, [loadMe]);

  const login = useCallback(async (identifier, password) => {
    const response = await apiPost('/auth/login', { identifier, password });
    const { token, user: loggedIn } = response.data;
    setSession(token, loggedIn);
    setUser(loggedIn);
    setLoading(false);
    return loggedIn;
  }, []);

  const register = useCallback(async (payload) => {
    const response = await apiPost('/auth/register', payload);
    return response.message;
  }, []);

  const logout = useCallback(() => {
    clearSession();
    setUser(null);
    setAcademicSession(null);
  }, []);

  const hasRole = useCallback((...roles) => Boolean(user && roles.includes(user.role)), [user]);

  const value = useMemo(
    () => ({ user, session, loading, login, register, logout, refresh: loadMe, hasRole }),
    [user, session, loading, login, register, logout, loadMe, hasRole]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
};
