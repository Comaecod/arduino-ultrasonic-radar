import { useEffect, useRef, useCallback } from 'react';
import { io } from 'socket.io-client';

/**
 * useSocket
 * ----------
 * Manages the Socket.IO connection to the Node backend (port 3000).
 *
 * Returns:
 *   socket        — the Socket.IO client instance (ref)
 *   serialConnect — (port, baud) => emit 'serial-connect'
 *   serialDisconnect — () => emit 'serial-disconnect'
 *
 * Callbacks (passed in options):
 *   onConnect        — fired on socket connect
 *   onDisconnect     — fired on socket disconnect
 *   onRadarData      — (data) => handle { angle, distance, timestamp }
 *   onSerialStatus   — (status) => handle { connected, port, error? }
 *
 * Callbacks are stored in refs so that passing new inline function
 * references on each render does not re-subscribe / reconnect the socket.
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

  const serialConnect = useCallback(
    (port, baud = 9600) => {
      if (socketRef.current) {
        socketRef.current.emit('serial-connect', { port, baud });
      }
    },
    []
  );

  const serialDisconnect = useCallback(() => {
    if (socketRef.current) {
      socketRef.current.emit('serial-disconnect');
    }
  }, []);

  useEffect(() => {
    // Backend runs on http://localhost:3000
    const socket = io('http://localhost:3000');
    socketRef.current = socket;

    socket.on('connect', () => {
      console.log('[Socket] Connected to server');
      if (callbackRef.current.onConnect) callbackRef.current.onConnect();
    });

    socket.on('disconnect', () => {
      console.log('[Socket] Disconnected from server');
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

  return { socket: socketRef, serialConnect, serialDisconnect };
}
