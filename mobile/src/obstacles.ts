import * as Haptics from "expo-haptics";
import { OBSTACLE_FRONT_M, OBSTACLE_HAPTIC_COOLDOWN_MS, OBSTACLE_SIDE_M } from "./config";
import { describe, Detection } from "./vision";

/** Objeto mais próximo dentro do limite (frente: maior; lados: menor). Perigos já têm aviso próprio. */
export function nearestObstacle(dets: Detection[]): Detection | null {
  let best: Detection | null = null;
  for (const d of dets) {
    if (d.danger || d.distance_m == null) continue;
    const limit = d.position === "frente" ? OBSTACLE_FRONT_M : OBSTACLE_SIDE_M;
    if (d.distance_m <= limit && (!best || d.distance_m < (best.distance_m as number))) best = d;
  }
  return best;
}

export function obstaclePhrase(d: Detection) {
  const { key, text } = describe(d);
  return { text: `Cuidado! ${text}`, key: `obst-${key}`, urgent: true };
}

let lastHapticAt = 0;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Vibração direcional: esquerda = 1 pulso, direita = 2 pulsos, frente = 3 pulsos. */
export async function obstacleHaptic(d: Detection) {
  const now = Date.now();
  if (now - lastHapticAt < OBSTACLE_HAPTIC_COOLDOWN_MS) return;
  lastHapticAt = now;
  const pulses = d.position === "esquerda" ? 1 : d.position === "direita" ? 2 : 3;
  for (let i = 0; i < pulses; i++) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    await sleep(160);
  }
}
