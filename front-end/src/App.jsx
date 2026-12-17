import { useRef, useState, useCallback } from 'react';
import { useSocket } from './hooks/useSocket';
import { useRadar } from './hooks/useRadar';
import ControlPanel from './components/ControlPanel';
import StatsPanel from './components/StatsPanel';
import Footer from './components/Footer';

/**
 * App
 * ---
 * Root component. Wires together:
 *   - Socket.IO connection (useSocket)
 *   - Radar canvas logic + animation loop (useRadar)
 *   - Left control panel (ControlPanel)
 *   - Right stats panel (StatsPanel)
 *   - Footer (Footer)
 *
 * The canvas fills the viewport; panels are absolutely positioned on top,
 * exactly as in the original ui/index.html.
 */
export default function App() {
  const canvasRef = useRef(null);
  const panelRef = useRef(null);
  const [collapsed, setCollapsed] = useState(false);
  const [syncedToServo, setSyncedToServo] = useState(false);

  // --- Socket ---------------------------------------------------------------
  const { socket, serialConnect, serialDisconnect } = useSocket({
    onConnect: () => {},
    onDisconnect: () => {},
  });

  // --- Radar ----------------------------------------------------------------
  const {
    radarStats,
    setParam,
    setSerialPort,
    connectArduino,
    switchToDemo,
    sweepSpeed,
  } = useRadar(canvasRef, socket, syncedToServo, (newMode) => {
    if (newMode === 'demo') {
      setSyncedToServo(false);
    }
  });

  // --- Collapse / expand ----------------------------------------------------
  const toggleCollapse = useCallback(() => {
    setCollapsed((prev) => !prev);
  }, []);

  // --- Sync servo beam ------------------------------------------------------
  const toggleSync = useCallback(() => {
    setSyncedToServo((prev) => !prev);
  }, []);

  // Expose serial emitters to useRadar via closure (already wired inside
  // useRadar through the socket prop), so button handlers just call
  // connectArduino / switchToDemo which internally call socket.emit.

  return (
    <>
      <canvas id="c" ref={canvasRef} />

      <ControlPanel
        mode={radarStats.mode}
        badgeText={radarStats.badgeText}
        badgeClass={radarStats.badgeClass}
        connStatusText={radarStats.connStatusText}
        connStatusClass={radarStats.connStatusClass}
        serialInfo={radarStats.serialInfo}
        onParamChange={setParam}
        onSerialPort={setSerialPort}
        onConnect={connectArduino}
        onSwitchDemo={switchToDemo}
        onToggleSync={toggleSync}
        synced={syncedToServo}
        currentSweepSpeed={sweepSpeed}
        panelRef={panelRef}
        collapsed={collapsed}
        onToggleCollapse={toggleCollapse}
      />

      <StatsPanel
        fps={radarStats.fps}
        blipCount={radarStats.blipCount}
        sweepDeg={radarStats.sweepDeg}
        serialInfo={radarStats.serialInfo}
      />

      <Footer />
    </>
  );
}
