import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

const STORAGE_KEY = 'afl-docs-checklist:actor';
const DEFAULT_ACTOR = 'Equipe QA';

interface UserContextValue {
  actor: string;
  setActor: (name: string) => void;
}

const UserContext = createContext<UserContextValue | null>(null);

export function UserProvider({ children }: { children: ReactNode }) {
  const [actor, setActorState] = useState<string>(() => {
    try {
      return window.localStorage.getItem(STORAGE_KEY)?.trim() || DEFAULT_ACTOR;
    } catch {
      return DEFAULT_ACTOR;
    }
  });

  const setActor = useCallback((name: string) => {
    const next = name.trim() || DEFAULT_ACTOR;
    setActorState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Armazenamento indisponível: mantém apenas em memória.
    }
  }, []);

  const value = useMemo(() => ({ actor, setActor }), [actor, setActor]);

  return <UserContext.Provider value={value}>{children}</UserContext.Provider>;
}

export function useUser(): UserContextValue {
  const context = useContext(UserContext);
  if (!context) throw new Error('useUser precisa estar dentro de UserProvider.');
  return context;
}
