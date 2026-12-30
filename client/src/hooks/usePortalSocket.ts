import { useEffect, useRef } from 'react';
import { useAuth } from '@/context/AuthContext';

export type PortalNotificationPayload = {
  title: string;
  message: string;
  link?: string;
  type?: 'info' | 'success' | 'warning';
};

/**
 * Listens on the authenticated user's personal socket room for portal pushes
 * (e.g. an engagement letter being sent) so the UI refreshes without a manual reload.
 */
export function usePortalSocket(onNotification: (payload: PortalNotificationPayload) => void) {
  const { socket } = useAuth();
  const handlerRef = useRef(onNotification);
  handlerRef.current = onNotification;

  useEffect(() => {
    if (!socket) return;
    const onPush = (payload: PortalNotificationPayload) => handlerRef.current?.(payload);
    socket.on('portal-notification', onPush);

    return () => {
      socket.off('portal-notification', onPush);
    };
  }, [socket]);
}
