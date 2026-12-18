/*
 * ============================================================================
 *  AUDIO UTILITIES
 * ============================================================================
 * Pure Web Audio API functions for radar blip feedback sounds.
 * No external audio files required — all tones are synthesized on the fly.
 * ============================================================================
 */

// Audio context is created lazily on first use (browsers block audio
// until the user interacts with the page anyway).
let audioCtx = null;

function getAudioContext() {
  if (!audioCtx) {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (AudioContext) {
      audioCtx = new AudioContext();
    }
  }
  return audioCtx;
}

/**
 * Play a short "blip" tone when a radar blip appears.
 * Pitch maps to distance: closer = higher/sharper tone, further = lower/blunter tone.
 * Distance range: 0–40 cm maps to ~1200 Hz (sharp) down to ~400 Hz (blunt).
 * Uses Web Audio API — no external audio file needed.
 *
 * @param {number} distanceCm - Distance in centimetres (0–40). Defaults to 20 cm.
 */
export function playBlip(distanceCm = 20) {
  const ctx = getAudioContext();
  if (!ctx) return;

  // Resume context if it was suspended by browser autoplay policy
  if (ctx.state === 'suspended') {
    ctx.resume();
  }

  // Map distance to frequency:
  //   0 cm  -> 1200 Hz (sharp, close)
  //  40 cm  -> 400 Hz  (blunt, far)
  const minFreq = 400;
  const maxFreq = 1200;
  const clampedDist = Math.min(Math.max(distanceCm, 0), 40);
  const frequency = maxFreq - (clampedDist / 40) * (maxFreq - minFreq);

  const duration = 0.1; // seconds
  const now = ctx.currentTime;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.type = 'sine';
  osc.frequency.setValueAtTime(frequency, now);

  // Quick attack, fast decay
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(0.5, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  osc.start(now);
  osc.stop(now + duration);

  // Clean up
  setTimeout(() => {
    osc.disconnect();
    gain.disconnect();
  }, duration * 1000 + 50);
}

/**
 * Toggle the audio context on/off. Call this from a user gesture (button click).
 */
export function initAudio() {
  getAudioContext();
}
