/*

Author : Rajveer Sharma
Date : 02 Dec 2026
@ Nxtwave

*/

/*
 * One refresh timer per browser tab for everything that updates by itself (the bell, the request
 * queues, the doubt-ticket pages, the inbox). Every tick refreshes all of them together, so a page
 * never pays for several timers. To stay well inside the hosting plan's monthly calls:
 *   - every 60 s from 10:00 to 17:00 IST, every 5 min outside those hours
 *   - nothing while the tab is hidden, or after 10 min with no mouse, keyboard or touch activity,
 *     except the bell's own check (onBackgroundTick), so a new message still chimes meanwhile
 *   - coming back (tab shown again, or the first activity after being idle) refreshes at once
 * Nobody is signed out. Browser only: on the server nothing starts.
 */

/** The bell's query (messages/api.ts uses it too), so a page can bring the bell's data along. */
export const INBOX_KEY = ["messages", "inbox"] as const;

export const LIVE_MS = 60_000;
export const QUIET_MS = 5 * 60_000;
export const IDLE_MS = 10 * 60_000;
const WORK_START = 10;
const WORK_END = 17;

const hourIst = new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Asia/Kolkata" });

/** 10:00–17:00 IST. */
export function inWorkHours(now = new Date()) {
  const h = Number(hourIst.format(now));
  return h >= WORK_START && h < WORK_END;
}

/** How long until the next refresh. */
export const liveDelay = (now = new Date()) => (inWorkHours(now) ? LIVE_MS : QUIET_MS);

type Listener = () => void;
const listeners = new Set<Listener>();
const background = new Set<Listener>();
let timer: ReturnType<typeof setTimeout> | undefined;
let lastActivity = Date.now();
let lastTick = Date.now();
let started = false;
let inboxSharers = 0;

const visible = () => typeof document === "undefined" || document.visibilityState === "visible";
const idle = () => Date.now() - lastActivity >= IDLE_MS;

function tick() {
  lastTick = Date.now();
  for (const fn of [...listeners]) {
    try {
      fn();
    } catch (err) {
      console.error("[live] refresh failed:", err);
    }
  }
}

/** Only the bell: kept checking while the tab is hidden or idle, so a new message still chimes. */
function backgroundTick() {
  for (const fn of [...background]) {
    try {
      fn();
    } catch (err) {
      console.error("[live] background refresh failed:", err);
    }
  }
}

function schedule() {
  clearTimeout(timer);
  if (!listeners.size && !background.size) return;
  timer = setTimeout(() => {
    if (visible() && !idle()) tick();
    else backgroundTick();
    schedule();
  }, liveDelay());
}

/** Back after being hidden or idle: refresh at once if a refresh was missed meanwhile. */
function wake() {
  if (!visible() || !listeners.size) return;
  if (Date.now() - lastTick >= liveDelay()) {
    tick();
    schedule();
  }
}

function onActivity() {
  const wasIdle = idle();
  lastActivity = Date.now();
  if (wasIdle) wake();
}

function start() {
  if (started || typeof window === "undefined") return;
  started = true;
  for (const type of ["pointerdown", "pointermove", "keydown", "wheel", "touchstart", "scroll"]) {
    window.addEventListener(type, onActivity, { passive: true, capture: true });
  }
  document.addEventListener("visibilitychange", () => {
    if (visible()) wake();
  });
}

/** Run `fn` on every refresh tick. Returns the unsubscribe. */
export function onLiveTick(fn: Listener): () => void {
  start();
  listeners.add(fn);
  if (listeners.size + background.size === 1) {
    lastTick = Date.now();
    schedule();
  }
  return () => {
    listeners.delete(fn);
    if (!listeners.size && !background.size) clearTimeout(timer);
  };
}

/**
 * Run `fn` on the ticks the tab skips while hidden or idle (the bell's check, so a new message chimes
 * while someone works in another tab or app). Same pace as the normal ticks. Returns the unsubscribe.
 */
export function onBackgroundTick(fn: Listener): () => void {
  start();
  background.add(fn);
  if (listeners.size + background.size === 1) {
    lastTick = Date.now();
    schedule();
  }
  return () => {
    background.delete(fn);
    if (!listeners.size && !background.size) clearTimeout(timer);
  };
}

/**
 * While a page brings the bell's data along with its own refresh (the doubt pages, the request
 * queues), the bell doesn't make a call of its own on each tick. Returns the release.
 */
export function shareInbox(): () => void {
  inboxSharers += 1;
  return () => {
    inboxSharers -= 1;
  };
}
export const inboxShared = () => inboxSharers > 0;
