/** Light tap feedback on devices that support it (Android Chrome); a silent no-op elsewhere. */
export function tapHaptic(ms = 10) {
  try {
    navigator.vibrate?.(ms);
  } catch {
    // Some browsers throw when vibration is blocked; feedback is optional.
  }
}
