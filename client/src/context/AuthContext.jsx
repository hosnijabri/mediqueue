import { createContext, useContext, useState, useEffect } from 'react';
import apiClient from '../config/apiClient';
import { applyUserLang } from '../i18n';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem('mediqueue_token'));
  const [loading, setLoading] = useState(true);

  // The account's saved language applies after login / session restore
  useEffect(() => { if (user?.lang) applyUserLang(user.lang); }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Restore authenticated session on page load
  useEffect(() => {
    const restoreSession = async () => {
      const savedToken = localStorage.getItem('mediqueue_token');
      if (!savedToken) {
        setLoading(false);
        return;
      }

      try {
        const response = await apiClient.get('/auth/me');
        if (response.data.success && response.data.user) {
          setUser(response.data.user);
        } else {
          logout();
        }
      } catch (err) {
        console.warn('Session expired or invalid token:', err.message);
        logout();
      } finally {
        setLoading(false);
      }
    };

    restoreSession();
  }, []);

  const login = async (email, password) => {
    const response = await apiClient.post('/auth/login', { email, password });
    if (response.data.success) {
      const { token: newToken, user: userData } = response.data;
      localStorage.setItem('mediqueue_token', newToken);
      setToken(newToken);
      setUser(userData);
      return { success: true, user: userData };
    }
    return { success: false, message: response.data.message || 'Login failed' };
  };

  const register = async (formData) => {
    const response = await apiClient.post('/auth/register', formData);
    if (response.data.success) {
      const { token: newToken, user: userData } = response.data;
      localStorage.setItem('mediqueue_token', newToken);
      setToken(newToken);
      setUser(userData);
      return { success: true, user: userData };
    }
    return { success: false, message: response.data.message || 'Registration failed' };
  };

  const logout = () => {
    localStorage.removeItem('mediqueue_token');
    setToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        isAuthenticated: !!user,
        login,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
