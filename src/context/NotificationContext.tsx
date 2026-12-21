import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { ToastNotification } from '@carbon/react';

type NotificationKind = 'success' | 'error' | 'info';

interface NotificationItem {
  id: number;
  kind: NotificationKind;
  title: string;
  subtitle?: string;
}

interface NotificationContextValue {
  notify: (kind: NotificationKind, title: string, subtitle?: string) => void;
}

const NotificationContext = createContext<NotificationContextValue | null>(null);

const KIND_MAP = {
  success: 'success',
  error: 'error',
  info: 'info',
} as const;

export function NotificationProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const counter = useRef(0);
  const timers = useRef<number[]>([]);

  const dismiss = useCallback((id: number) => {
    setItems((current) => current.filter((item) => item.id !== id));
  }, []);

  const notify = useCallback(
    (kind: NotificationKind, title: string, subtitle?: string) => {
      counter.current += 1;
      const id = counter.current;
      setItems((current) => [...current, { id, kind, title, subtitle }]);
      const timer = window.setTimeout(() => dismiss(id), 6000);
      timers.current.push(timer);
    },
    [dismiss],
  );

  useEffect(() => {
    return () => {
      timers.current.forEach((timer) => window.clearTimeout(timer));
    };
  }, []);

  const value = useMemo(() => ({ notify }), [notify]);

  return (
    <NotificationContext.Provider value={value}>
      {children}
      <div className="app-toasts" aria-live="polite">
        {items.map((item) => (
          <ToastNotification
            key={item.id}
            kind={KIND_MAP[item.kind]}
            title={item.title}
            subtitle={item.subtitle}
            lowContrast
            onCloseButtonClick={() => dismiss(item.id)}
            className="app-toast"
          />
        ))}
      </div>
    </NotificationContext.Provider>
  );
}

export function useNotifications(): NotificationContextValue {
  const context = useContext(NotificationContext);
  if (!context) throw new Error('useNotifications precisa estar dentro de NotificationProvider.');
  return context;
}
