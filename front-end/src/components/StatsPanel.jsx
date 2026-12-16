/**
 * StatsPanel
 * ----------
 * Right stats panel: FPS, Blips, Sweep, Port.
 * Mirrors the original ui/index.html #stats panel exactly.
 */
export default function StatsPanel({ fps, blipCount, sweepDeg, serialInfo }) {
  return (
    <div id="stats" className="panel">
      <div>
        FPS: <span id="fps">{fps}</span>
      </div>
      <div>
        Blips: <span id="blipCount">{blipCount}</span>
      </div>
      <div>
        Sweep: <span id="sweepDeg">{sweepDeg}</span>°
      </div>
      <div>
        Port: <span id="serialInfo">{serialInfo}</span>
      </div>
    </div>
  );
}
