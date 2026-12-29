/**
 * Light or dark mode. The choice lives in localStorage, and `COLOR_MODE_SCRIPT`
 * turns it into the `data-theme` attribute that `globals.css` keys off.
 */

export type ColorMode = "system" | "light" | "dark";

const KEY = "theme";
const EVENT = "thyme:color-mode";

/**
 * Runs in <head> before the first paint, so a dark page never flashes white. It
 * then keeps the attribute right when the choice, another tab or the device
 * changes.
 */
export const COLOR_MODE_SCRIPT = `(function(){
var q=matchMedia("(prefers-color-scheme: dark)");
function apply(){var t=null;try{t=localStorage.getItem("${KEY}")}catch(e){}
document.documentElement.dataset.theme=t==="dark"||t==="light"?t:q.matches?"dark":"light"}
apply();q.addEventListener("change",apply);addEventListener("storage",apply);addEventListener("${EVENT}",apply)
})()`;

export function readColorMode(): ColorMode {
  try {
    const stored = localStorage.getItem(KEY);
    return stored === "light" || stored === "dark" ? stored : "system";
  } catch {
    return "system";
  }
}

export function setColorMode(mode: ColorMode) {
  try {
    if (mode === "system") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, mode);
  } catch {
    // Storage is blocked, so the choice can't be kept
  }
  applyColorMode();
}

/** Has the script above set `data-theme` again. */
export function applyColorMode() {
  window.dispatchEvent(new Event(EVENT));
}

export function subscribeToColorMode(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}
