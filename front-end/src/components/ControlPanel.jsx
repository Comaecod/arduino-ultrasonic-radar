import { useState } from 'react';

/**
 * ControlPanel
 * ------------
 * Left control panel: all user-tunable radar parameters.
 * Mirrors the original ui/index.html #ui panel exactly (same HTML structure,
 * same classes, same behavior).
 *
 * Props:
 *   mode          — 'demo' | 'arduino'
 *   badgeText     — badge display text
 *   badgeClass    — badge CSS class
 *   connStatusText— connection status text
 *   connStatusClass — connection status CSS class
 *   serialInfo    — serial port display text
 *   onParamChange — (id, value, transform) => param updater from useRadar
 *   onSerialPort  — (value) => serial port input updater
 *   onConnect     — connect to Arduino handler
 *   onSwitchDemo  — switch to demo mode handler
 *   onClear       — clear blips handler
 *   panelRef      — ref to the panel div (for collapse toggle)
 *   collapsed     — boolean, is panel collapsed
 *   onToggleCollapse — () => toggle collapsed state
 */
export default function ControlPanel({
  mode,
  badgeText,
  badgeClass,
  connStatusText,
  connStatusClass,
  serialInfo,
  onParamChange,
  onSerialPort,
  onConnect,
  onSwitchDemo,
  onClear,
  onToggleSync,
  synced,
  panelRef,
  collapsed,
  onToggleCollapse,
}) {
  const [serialPortValue, setSerialPortValue] = useState('COM3');

  // Slider display values (kept in React state so the <span class="val"> updates)
  const [valSweep, setValSweep] = useState('400');
  const [valBeamW, setValBeamW] = useState('18');
  const [valRadius, setValRadius] = useState('45');
  const [valSpawn, setValSpawn] = useState('4');
  const [valMaxBlips, setValMaxBlips] = useState('60');
  const [valColorH, setValColorH] = useState('180');
  const [valBeamHue, setValBeamHue] = useState('120');

  const isArduino = mode === 'arduino';

  // When synced to servo, moving any slider turns sync off
  const handleSliderInput = (handler) => (e) => {
    if (synced) {
      onToggleSync();
    }
    handler(e);
  };

  return (
    <div
      id="ui"
      className={`panel ${mode === 'demo' ? 'mode-demo' : 'mode-arduino'}${
        collapsed ? ' collapsed' : ''
      }`}
      ref={panelRef}
    >
      <h2 onClick={onToggleCollapse}>
        DRISHTI (दृष्टि)
        <span id="modeBadge" className={badgeClass}>
          {badgeText}
        </span>
      </h2>

      <div className="row">
        <label>Sweep speed</label>
        <input
          id="sweep"
          type="range"
          min="5"
          max="400"
          value={valSweep}
          onInput={handleSliderInput((e) => {
            const v = e.target.value;
            setValSweep(v);
            onParamChange('sweepSpeed', v, (vv) => vv / 1000);
          })}
        />
        <span className="val" id="v-sweep">
          {valSweep}
        </span>
      </div>

      <div className="demo-controls">
        <div className="row">
          <label>Beam width (°)</label>
          <input
            id="beamW"
            type="range"
            min="1"
            max="60"
            value={valBeamW}
            onInput={handleSliderInput((e) => {
              const v = e.target.value;
              setValBeamW(v);
              onParamChange('beamWidth', v, (vv) => (vv * Math.PI) / 180);
            })}
          />
          <span className="val" id="v-beamW">
            {valBeamW}
          </span>
        </div>

        <div className="row">
          <label>Radar radius (%)</label>
          <input
            id="radius"
            type="range"
            min="20"
            max="90"
            value={valRadius}
            onInput={handleSliderInput((e) => {
              const v = e.target.value;
              setValRadius(v);
              onParamChange('radiusPct', v);
            })}
          />
          <span className="val" id="v-radius">
            {valRadius}
          </span>
        </div>

        <div className="row">
          <label>Auto-spawn rate</label>
          <input
            id="spawn"
            type="range"
            min="0"
            max="20"
            value={valSpawn}
            onInput={handleSliderInput((e) => {
              const v = e.target.value;
              setValSpawn(v);
              onParamChange('spawnRate', v);
            })}
          />
          <span className="val" id="v-spawn">
            {valSpawn}
          </span>
        </div>

        <div className="row">
          <label>Max blips</label>
          <input
            id="maxBlips"
            type="range"
            min="10"
            max="200"
            value={valMaxBlips}
            onInput={handleSliderInput((e) => {
              const v = e.target.value;
              setValMaxBlips(v);
              onParamChange('maxBlips', v);
            })}
          />
          <span className="val" id="v-maxBlips">
            {valMaxBlips}
          </span>
        </div>

        <div className="row">
          <label>Base hue</label>
          <input
            id="colorH"
            type="range"
            min="0"
            max="360"
            value={valColorH}
            onInput={handleSliderInput((e) => {
              const v = e.target.value;
              setValColorH(v);
              onParamChange('baseHue', v);
            })}
          />
          <span className="val" id="v-colorH">
            {valColorH}
          </span>
        </div>

        <div className="row">
          <label>Beam hue</label>
          <input
            id="beamHue"
            type="range"
            min="0"
            max="360"
            value={valBeamHue}
            onInput={handleSliderInput((e) => {
              const v = e.target.value;
              setValBeamHue(v);
              onParamChange('beamHue', v);
            })}
          />
          <span className="val" id="v-beamHue">
            {valBeamHue}
          </span>
        </div>
      </div>

      <div className={`row arduino-only ${!isArduino ? 'hidden' : ''}`}>
        <label>Serial port</label>
        <input
          id="serialPort"
          type="text"
          value={serialPortValue}
          placeholder="e.g. COM3"
          onChange={(e) => {
            setSerialPortValue(e.target.value);
            onSerialPort(e.target.value);
          }}
        />
      </div>

      <button id="connect" onClick={onConnect} disabled={isArduino}>
        {isArduino ? 'Connected Arduino' : 'Connect to Arduino'}
      </button>
      <button
        id="switchToDemo"
        className={isArduino ? '' : 'hidden'}
        onClick={onSwitchDemo}
      >
        Switch to Demo Mode
      </button>
      <button id="clear" onClick={onClear}>
        Clear Blips
      </button>

      {isArduino && (
        <button
          id="syncServo"
          onClick={onToggleSync}
          style={
            synced
              ? { background: '#6bff6b', color: '#000', borderColor: '#6bff6b' }
              : undefined
          }
        >
          {synced ? 'Synced to Servo' : 'Sync Servo Beam'}
        </button>
      )}

      <div className="panel-hint">
        Click to add blip &bull; Right-click to remove nearest &bull; Drag to pan
      </div>

      <div className={`status ${connStatusClass}`} id="connStatus">
        {connStatusText}
      </div>
    </div>
  );
}
