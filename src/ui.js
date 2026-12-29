// Shared DOM helpers for the game's interface. Everything the player sees or
// touches is a DOM element over the canvas, so buttons and labels go through
// here and stay consistent in look and behaviour.

// A touch screen, not a browser that merely knows what touch is.
export const isTouch = () => window.matchMedia('(any-pointer: coarse)').matches;

/// Create an element with a class and an optional parent.
export function make(tag, className, parent) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (parent) parent.appendChild(node);
  return node;
}

/// A button that fires on pointerdown, so a game control answers the instant
/// the thumb lands rather than waiting for a click. Mouse, pen and finger all
/// send pointer events, so one handler covers every device.
export function makeButton({ label, icon, text, className = 'g-btn', parent, onPress, onRelease }) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.setAttribute('aria-label', label || text || icon || 'button');
  if (icon) button.style.backgroundImage = `var(--icon-${icon})`;
  if (text) button.textContent = text;

  button.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    event.stopPropagation();
    try { button.setPointerCapture(event.pointerId); } catch { /* not fatal */ }
    onPress?.(event);
  });

  if (onRelease) {
    const release = (event) => {
      event.preventDefault();
      onRelease(event);
    };
    button.addEventListener('pointerup', release);
    button.addEventListener('pointercancel', release);
  }

  parent?.appendChild(button);
  return button;
}

/// Clamp a value into a range.
export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

/// Frame-rate independent smoothing toward a target.
export const damp = (current, target, lambda, dt) =>
  current + (target - current) * (1 - Math.exp(-lambda * dt));

/// Format seconds as M:SS.
export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
