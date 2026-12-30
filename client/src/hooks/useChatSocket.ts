import { useEffect, useRef, useState, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import type { ChatMessage } from '../lib/chatHelpers';
import { mapApiMessage } from '../lib/chatMessageUtils';

export type TypingUser = { userId: string; name: string };

type UseChatSocketOptions = {
  roomId: string | null;
  onMessage?: (msg: ChatMessage) => void;
  onRoomsUpdated?: () => void;
  onReaction?: (payload: { messageId: string; roomId: string }) => void;
};

export function useChatSocket({
  roomId,
  onMessage,
  onRoomsUpdated,
  onReaction,
}: UseChatSocketOptions) {
  const { user, socket } = useAuth();
  const [connected, setConnected] = useState(false);
  const [typingUsers, setTypingUsers] = useState<TypingUser[]>([]);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const roomIdRef = useRef(roomId);
  const onMessageRef = useRef(onMessage);
  const onRoomsUpdatedRef = useRef(onRoomsUpdated);
  const onReactionRef = useRef(onReaction);

  roomIdRef.current = roomId;
  onMessageRef.current = onMessage;
  onRoomsUpdatedRef.current = onRoomsUpdated;
  onReactionRef.current = onReaction;

  useEffect(() => {
    if (!socket) return;
    const updateConnection = () => setConnected(socket.connected);
    const message = (payload: Record<string, unknown>) => onMessageRef.current?.(mapApiMessage(payload));
    const roomsUpdated = () => onRoomsUpdatedRef.current?.();
    const typing = (payload: { roomId?: string; typing?: TypingUser[] }) => {
      if (payload.roomId && payload.roomId === roomIdRef.current) {
        setTypingUsers(payload.typing || []);
      }
    };
    const reaction = (payload: { messageId: string; roomId: string }) => onReactionRef.current?.(payload);
    updateConnection();
    socket.on('connect', updateConnection);
    socket.on('disconnect', updateConnection);
    socket.on('chat-message', message);
    socket.on('chat-rooms-updated', roomsUpdated);
    socket.on('chat-typing', typing);
    socket.on('chat-reaction', reaction);

    return () => {
      socket.off('connect', updateConnection);
      socket.off('disconnect', updateConnection);
      socket.off('chat-message', message);
      socket.off('chat-rooms-updated', roomsUpdated);
      socket.off('chat-typing', typing);
      socket.off('chat-reaction', reaction);
    };
  }, [socket]);

  useEffect(() => {
    if (!socket?.connected || !roomId || !connected) return;

    socket.emit('join-chat-room', { roomId }, (ack?: { ok?: boolean; typing?: TypingUser[] }) => {
      if (ack?.typing) setTypingUsers(ack.typing);
    });

    return () => {
      if (socket.connected) socket.emit('leave-chat-room', { roomId });
      setTypingUsers([]);
    };
  }, [socket, roomId, connected]);

  const emitTyping = useCallback(
    (active: boolean) => {
      if (!socket?.connected || !roomId || !user) return;
      const displayName = [user.firstName, user.lastName].filter(Boolean).join(' ');
      socket.emit('chat-typing', { roomId, active, displayName });
      if (active) {
        if (typingTimer.current) clearTimeout(typingTimer.current);
        typingTimer.current = setTimeout(() => {
          socket.emit('chat-typing', { roomId, active: false, displayName });
        }, 3000);
      }
    },
    [socket, roomId, user]
  );

  return { connected, typingUsers, emitTyping };
}
