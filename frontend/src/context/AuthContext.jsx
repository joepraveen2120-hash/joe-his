import { createContext, useContext, useState } from 'react';
import { forgetUser } from '../utils/look';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const stored = localStorage.getItem('user');
    if (!stored) return null;
    const parsed = JSON.parse(stored);
    // Stale session without permissions — force re-login
    if (parsed && parsed.role !== 'ADMIN' && !parsed.permissions) {
      forgetUser();
      return null;
    }
    return parsed;
  });

  const login = (data) => {
    localStorage.setItem('token', data.token);
    localStorage.setItem('user', JSON.stringify(data));
    setUser(data);
  };

  const logout = () => {
    forgetUser();
    setUser(null);
  };

  // True when the user holds at least one of the given permissions, like @perm.has(...) on the server.
  // ADMIN bypasses all permission checks. This only decides what a page shows: the server checks again.
  const hasPermission = (...keys) => {
    if (!user) return false;
    if (user.role === 'ADMIN') return true;
    const own = user.permissions instanceof Set ? [...user.permissions] : user.permissions;
    return Array.isArray(own) && keys.some(key => own.includes(key));
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, hasPermission }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
