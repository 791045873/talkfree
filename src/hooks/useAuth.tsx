import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  errorMessage,
  getAuthStatus,
  login as loginRequest,
  logout as logoutRequest,
} from '../lib/backend';

type AuthState = 'checking' | 'authenticated' | 'locked';

interface AuthContextValue {
  state: AuthState;
  error: string | null;
  login: (password: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>('checking');
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const authenticated = await getAuthStatus();
      setState(authenticated ? 'authenticated' : 'locked');
      setError(null);
    } catch (err) {
      setState('locked');
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const login = useCallback(async (password: string) => {
    setError(null);
    try {
      await loginRequest(password);
      setState('authenticated');
    } catch (err) {
      setError(errorMessage(err));
      throw err;
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await logoutRequest();
    } finally {
      setState('locked');
    }
  }, []);

  const value = useMemo(
    () => ({ state, error, login, logout, refresh }),
    [state, error, login, logout, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
