import * as Speech from "expo-speech";
import { setAudioModeAsync } from "expo-audio";
import { REPEAT_COOLDOWN_MS } from "./config";

const lastSpoken = new Map<string, number>();

// Velocidade da voz, última informação falada e "silêncio" (comandos de voz)
let rate = 1.0;
let lastInfo = "";
let mutedUntil = 0;

export function getRate() {
  return rate;
}
export function setRate(r: number) {
  rate = Math.round(Math.min(1.6, Math.max(0.6, r)) * 10) / 10;
  return rate;
}
/** Cala os avisos comuns por um tempo; alertas urgentes (perigo, obstáculo) continuam. */
export function silence(ms: number) {
  mutedUntil = Date.now() + ms;
  Speech.stop();
}
/** Repete a última informação (detecção, descrição, texto lido ou objeto achado). */
export function repeatLast(): boolean {
  if (!lastInfo) return false;
  sayNow(lastInfo);
  return true;
}

/** No iPhone, a voz some quando o botão lateral de silêncio está ligado. Isto força o som. */
export async function initAudio() {
  try {
    await setAudioModeAsync({ playsInSilentMode: true });
  } catch {
    // sem problema: segue com a configuração padrão
  }
}

export type Phrase = { text: string; key?: string; urgent?: boolean };

/**
 * Fala várias frases de uma vez só (uma "fala" por ciclo, sem fila acumulada).
 * - respeita o tempo de espera por chave, para não repetir o mesmo aviso;
 * - se já estiver falando, só interrompe para avisos urgentes.
 * Retorna true se falou alguma coisa.
 */
export async function sayBatch(phrases: Phrase[]): Promise<boolean> {
  const now = Date.now();
  const muted = now < mutedUntil;
  const fresh = phrases.filter(
    (p) => (!muted || p.urgent) && now - (lastSpoken.get(p.key ?? p.text) ?? 0) >= REPEAT_COOLDOWN_MS
  );
  if (!fresh.length) return false;

  const urgent = fresh.some((p) => p.urgent);
  if (!urgent) {
    try {
      if (await Speech.isSpeakingAsync()) return false;
    } catch {
      // ignora
    }
  } else {
    Speech.stop();
  }

  fresh.forEach((p) => lastSpoken.set(p.key ?? p.text, now));
  lastInfo = fresh.map((p) => p.text).join(" ");
  Speech.speak(lastInfo, { language: "pt-BR", rate });
  return true;
}

export function say(text: string, key?: string, urgent = false) {
  return sayBatch([{ text, key, urgent }]);
}

export function sayNow(text: string, remember = false) {
  if (remember) lastInfo = text;
  Speech.stop();
  Speech.speak(text, { language: "pt-BR", rate });
}

export function stopSpeaking() {
  Speech.stop();
}

