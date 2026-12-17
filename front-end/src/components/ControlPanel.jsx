import { useState } from 'react';

/**
 * ControlPanel
 * ------------
 * Left control panel: all user-tunable radar parameters.
 * Mirrors the original ui/index.html #ui panel exactly (same HTML structure,
 * same classes, same behavior).
 *
 * Slider rows are rendered from a config array via the SliderRow sub-component,
 * keeping the JSX DRY. Each row shares the same pattern: label, range input,
 * value display, and onInput handler.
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
 *   onToggleSync  — () => toggle sync-to-servo state
 *   synced        — boolean, is beam synced to servo
 *   panelRef      — ref to the panel div (for collapse toggle)
 *   collapsed     — boolean, is panel collapsed
 *   onToggleCollapse — () => toggle collapsed state
 */

/**
 * SliderRow — a single tunable parameter row.
 * Encapsulates the shared pattern: label, range input, value span,
 * auto-unsync-on-change, and param update.
 */
function SliderRow({
  id, label, min, max, value, setValue, param, transform, onToggleSync, synced, onParamChange,
}) {
  const handleInput = (e) => {
    const v = e.target.value;
    setValue(v);
    if (synced) onToggleSync();
    onParamChange(param, v, transform);
  };

  return (
    <div className="row" key={id}>
      <label>{label}</label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        value={value}
        onInput={handleInput}
      />
      <span className="val" id={`v-${id}`}>{value}</span>
    </div>
  );
}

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
  onToggleSync,
  synced,
  currentSweepSpeed,
  panelRef,
  collapsed,
  onToggleCollapse,
}) {
  const [serialPortValue, setSerialPortValue] = useState('COM3');

  // Slider display values (kept in React state so the <span class="val"> updates)
  const [sliderValues, setSliderValues] = useState({
    sweep: '400',
    beamW: '18',
    radius: '45',
    spawn: '4',
    colorH: '180',
    beamHue: '120',
  });

  const isArduino = mode === 'arduino';

  // Slider configuration shared by all rows: id, label, min, max, param name, value transform
  const allSliderConfigs = [
    { id: 'sweep', label: 'Sweep speed', min: 5, max: 400, param: 'sweepSpeed', transform: (v) => v / 1000 },
    { id: 'beamW', label: 'Beam width (°)', min: 1, max: 60, param: 'beamWidth', transform: (v) => (v * Math.PI) / 180 },
    { id: 'radius', label: 'Radar radius (%)', min: 20, max: 90, param: 'radiusPct', transform: (v) => v },
    { id: 'spawn', label: 'Auto-spawn rate', min: 0, max: 20, param: 'spawnRate', transform: (v) => v },
    { id: 'colorH', label: 'Base hue', min: 0, max: 360, param: 'baseHue', transform: (v) => v },
    { id: 'beamHue', label: 'Beam hue', min: 0, max: 360, param: 'beamHue', transform: (v) => v },
  ];

  // Sliders visible in BOTH demo and arduino modes (excluding sweep which is rendered manually above,
  // and excluding spawn which is demo-only)
  const sharedSliderConfigs = allSliderConfigs.filter(
    (cfg) => cfg.id !== 'sweep' && cfg.id !== 'spawn'
  );

  // Sliders visible only in demo mode
  const demoOnlySliderConfigs = allSliderConfigs.filter((cfg) => cfg.id === 'spawn');

  const setSliderValue = (id, v) => {
    setSliderValues((prev) => ({ ...prev, [id]: v }));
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

      {/* Sweep speed (always visible, outside demo-controls) */}
      <div className="row">
        <label>Sweep speed</label>
        <input
          id="sweep"
          type="range"
          min="5"
          max="400"
          value={sliderValues.sweep}
          onInput={(e) => {
            const v = e.target.value;
            setSliderValue('sweep', v);
            if (synced) onToggleSync();
            onParamChange('sweepSpeed', v, (vv) => vv / 1000);
          }}
        />
        <span className="val" id="v-sweep">{sliderValues.sweep}</span>
      </div>

      {/* Shared sliders: visible in both demo and arduino modes */}
      {sharedSliderConfigs.map((cfg) => (
        <SliderRow
          key={cfg.id}
          id={cfg.id}
          label={cfg.label}
          min={cfg.min}
          max={cfg.max}
          value={sliderValues[cfg.id]}
          setValue={(v) => setSliderValue(cfg.id, v)}
          param={cfg.param}
          transform={cfg.transform}
          onToggleSync={onToggleSync}
          synced={synced}
          onParamChange={onParamChange}
        />
      ))}

      {/* Demo-only sliders: hidden in arduino mode via CSS */}
      <div className="demo-controls">
        {demoOnlySliderConfigs.map((cfg) => (
          <SliderRow
            key={cfg.id}
            id={cfg.id}
            label={cfg.label}
            min={cfg.min}
            max={cfg.max}
            value={sliderValues[cfg.id]}
            setValue={(v) => setSliderValue(cfg.id, v)}
            param={cfg.param}
            transform={cfg.transform}
            onToggleSync={onToggleSync}
            synced={synced}
            onParamChange={onParamChange}
          />
        ))}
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

      {isArduino && (
        <button
          id="syncServo"
          onClick={() => {
            onToggleSync();
            if (!synced) {
              // When enabling sync, update sweep speed slider to match current speed
              setSliderValue('sweep', Math.round(currentSweepSpeed * 1000));
            }
          }}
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
