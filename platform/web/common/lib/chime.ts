/*

Author : Rajveer Sharma
Date : 02 Dec 2026
@ Nxtwave

*/

/*
 * The notification chime: a short, soft two-note sound made in the browser (Web Audio), so there is
 * no sound file to download. Played when the bell's unread count goes up or a new doubt ticket comes
 * into the SDI's hall queue. Each person can turn it off (profile menu); the choice is kept on that
 * computer. Browsers only allow sound after the page has been clicked or typed in once, so the audio
 * is unlocked on the first such action.
 */

const KEY = "nx_sound";

/** On unless this person turned it off on this computer. */
export function soundOn(): boolean {
  try {
    return localStorage.getItem(KEY) !== "off";
  } catch {
    return true;
  }
}

export function setSoundOn(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    // Storage blocked (private window): the sound just stays on for this visit.
  }
}

type Counts = { unread: number; doubtsOpen: number };

/**
 * Whether new counts mean something new arrived: the unread messages or the open doubts in the hall
 * went up. The first counts after the page opens never chime (nothing "arrived", it was already there).
 */
export function arrived(before: Counts | null, now: Counts): boolean {
  if (!before) return false;
  return now.unread > before.unread || now.doubtsOpen > before.doubtsOpen;
}

let ctx: AudioContext | null = null;
let primed = false;

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx ??= new AC();
  return ctx;
}

/**
 * Unlock audio on a click or key press (browsers block sound until then). Not only the first one: the
 * browser can pause audio again later (the computer slept, headphones changed, a long time in the
 * background), and before this the chime then stayed silent until the page was reloaded.
 */
export function primeChime() {
  if (primed || typeof window === "undefined") return;
  primed = true;
  const unlock = () => {
    const ac = audio();
    if (ac && ac.state !== "running") void ac.resume().catch(() => {});
  };
  window.addEventListener("pointerdown", unlock, true);
  window.addEventListener("keydown", unlock, true);
}

/** Two soft notes (E6 then A6), about half a second. Silent when turned off or not yet unlocked. */
export function playChime() {
  if (!soundOn()) return;
  const ac = audio();
  if (!ac) return;
  // Paused since it was unlocked: try to wake it (allowed once the page has been clicked), then play.
  if (ac.state !== "running") {
    void ac
      .resume()
      .then(() => {
        if (ac.state === "running") notes(ac);
      })
      .catch(() => {});
    return;
  }
  notes(ac);
}

function notes(ac: AudioContext) {
  const start = ac.currentTime + 0.02;
  for (const [i, freq] of [1318.5, 1760].entries()) {
    const t = start + i * 0.16;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.12, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    osc.connect(gain).connect(ac.destination);
    osc.start(t);
    osc.stop(t + 0.4);
  }
}
