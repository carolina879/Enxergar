import { Detection, describe } from "./vision";
import { SMART_APPROACH_M, SMART_FORGET_MS, SMART_QUIET, SMART_REMIND_MS } from "./config";

type Seen = { lastSeen: number; announced: boolean; dist: number | null; at: number };
const seen = new Map<string, Seen>();

/**
 * Modo silencioso inteligente: vale falar este objeto agora?
 * Sim se for novo (nunca visto ou sumiu por um tempo), se chegou mais perto, ou como lembrete.
 * Não grava nada como "falado": isso só acontece em commitNews, depois que o app falou de verdade.
 */
export function isNews(d: Detection, now = Date.now()): boolean {
  if (!SMART_QUIET) return true;
  const key = describe(d).key;
  let e = seen.get(key);
  if (!e || now - e.lastSeen > SMART_FORGET_MS) {
    e = { lastSeen: now, announced: false, dist: null, at: 0 };
    seen.set(key, e);
    return true;
  }
  e.lastSeen = now;
  if (!e.announced) return true; // ainda não conseguiu falar
  const closer = d.distance_m != null && e.dist != null && e.dist - d.distance_m >= SMART_APPROACH_M;
  return closer || now - e.at > SMART_REMIND_MS;
}

/** Chame depois que o app realmente falou sobre estes objetos. */
export function commitNews(d: Detection, now = Date.now()) {
  const e = seen.get(describe(d).key);
  if (!e) return;
  e.announced = true;
  e.dist = d.distance_m;
  e.at = now;
}

export function resetSmart() {
  seen.clear();
}
