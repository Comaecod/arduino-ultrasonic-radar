import { useEffect, useRef, useCallback } from 'react';
import { io } from 'socket.io-client';

/**
 * useSocket
 * ----------
 * Manages the Socket.IO connection to the Node backend (port 3000).
 *
 * Returns:
 *   socket — the Socket.IO client instance (ref)
 *
 * Callbacks (passed in options):
 *   onConnect        — fired on socket connect
 *   onDisconnect     — fired on socket disconnect
 *   onRadarData      — (data) => handle { angle, distance, timestamp }
 *   onSerialStatus   — (status) => handle { connected, port, error? }
 */
export function useSocket({
  onConnect,
  onDisconnect,
  onRadarData,
  onSerialStatus,
}) {
  const socketRef = useRef(null);

  // Keep latest callbacks in a ref so the effect never needs to re-subscribe
  const callbackRef = useRef({ onConnect, onDisconnect, onRadarData, onSerialStatus });
  callbackRef.current = { onConnect, onDisconnect, onRadarData, onSerialStatus };

  useEffect(() => {
    const socket = io(import.meta.env.VITE_API_URL || 'http://localhost:3000');
    socketRef.current = socket;

    socket.on('connect', () => {
      if (callbackRef.current.onConnect) callbackRef.current.onConnect();
    });

    socket.on('disconnect', () => {
      if (callbackRef.current.onDisconnect) callbackRef.current.onDisconnect();
    });

    // Live radar reading from Arduino: { angle, distance, timestamp }
    socket.on('radar-data', (data) => {
      if (callbackRef.current.onRadarData) callbackRef.current.onRadarData(data);
    });

    socket.on('serial-status', (status) => {
      if (callbackRef.current.onSerialStatus) callbackRef.current.onSerialStatus(status);
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return { socket: socketRef };
}
