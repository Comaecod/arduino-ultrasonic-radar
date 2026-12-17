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
    connectArduino,
    switchToDemo,
    getSweepSpeed,
  } = useRadar(canvasRef, socket, syncedToServo, (newMode) => {
    if (newMode === 'demo') {
      setSyncedToServo(false);
    }
  });

  // --- Connect / Switch to Demo handler -------------------------------------
  const handleConnectClick = useCallback(() => {
    if (syncedToServo) {
      // Currently in Arduino mode — switch to demo
      switchToDemo();
    } else {
      // Currently in demo mode — connect to Arduino
      connectArduino();
    }
  }, [syncedToServo, connectArduino, switchToDemo]);

  // --- Collapse / expand ----------------------------------------------------
  const toggleCollapse = useCallback(() => {
    setCollapsed((prev) => !prev);
  }, []);

  // --- Sync servo beam ------------------------------------------------------
  const toggleSync = useCallback(() => {
    setSyncedToServo((prev) => !prev);
  }, []);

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
        onConnect={handleConnectClick}
        onToggleSync={toggleSync}
        synced={syncedToServo}
        currentSweepSpeed={getSweepSpeed}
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
