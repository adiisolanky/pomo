import { createContext, useCallback, useContext, useState } from 'react';
import { X } from 'lucide-react';
import { playChime, showBrowserNotification } from '../utils/soundUtils';

const NotificationContext = createContext(null);

export function NotificationProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    ({
      title,
      description = '',
      tone = 'lavender',
      sound = null,
      browser = false,
      soundEnabled = true,
      notificationsEnabled = false,
      duration = 4500,
    }) => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, title, description, tone }]);

      if (sound && soundEnabled) {
        playChime(sound);
      }
      if (browser && notificationsEnabled) {
        showBrowserNotification(title, description);
      }

      if (duration > 0) {
        window.setTimeout(() => {
          setToasts((prev) => prev.filter((t) => t.id !== id));
        }, duration);
      }
    },
    []
  );

  return (
    <NotificationContext.Provider value={{ notify, dismiss }}>
      {children}
      <div className="toast-stack" aria-live="polite" aria-label="Notifications">
        {toasts.map((toast) => (
          <div key={toast.id} className="toast" role="status">
            <span className={`toast-dot ${toast.tone}`} aria-hidden="true" />
            <div className="toast-content">
              <div className="toast-title">{toast.title}</div>
              {toast.description && <div className="toast-desc">{toast.description}</div>}
            </div>
            <button
              type="button"
              className="btn-ghost"
              style={{ padding: 2, borderRadius: 6 }}
              onClick={() => dismiss(toast.id)}
              aria-label="Dismiss notification"
            >
              <X size={14} />
            </button>
          </div>
        ))}
      </div>
    </NotificationContext.Provider>
  );
}

export function useNotification() {
  const ctx = useContext(NotificationContext);
  if (!ctx) throw new Error('useNotification must be used inside NotificationProvider');
  return ctx;
}
