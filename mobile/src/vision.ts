import { BACKEND_URL, REQUEST_TIMEOUT_MS } from "./config";
import { spokenDistance } from "./geo";

export type Detection = {
  label: string; // nome em português
  position: "esquerda" | "frente" | "direita";
  angle_deg: number; // desvio horizontal em relação ao centro da câmera (+ = direita)
  distance_m: number | null; // estimativa
  danger: boolean;
  static: boolean; // false para pessoas, animais e veículos (não vão para o mapa da sala)
  confidence: number;
};

/** fetch com tempo limite: sem isso, um IP errado deixa o app esperando para sempre. */
async function fetchWithTimeout(url: string, init: RequestInit, ms = REQUEST_TIMEOUT_MS) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: ctl.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function checkBackend(): Promise<boolean> {
  try {
    const res = await fetchWithTimeout(`${BACKEND_URL}/health`, {}, 4000);
    return res.ok;
  } catch {
    return false;
  }
}

/** Envia uma foto (base64 JPEG) ao backend e recebe os objetos detectados. */
export async function detectObjects(base64Jpeg: string, indoor: boolean, find?: string): Promise<Detection[]> {
  const res = await fetchWithTimeout(`${BACKEND_URL}/detect`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ image_base64: base64Jpeg, indoor, find }),
  });
  if (!res.ok) throw new Error(`Backend respondeu ${res.status}`);
  const json = await res.json();
  return json.detections as Detection[];
}

function distanceText(m: number | null): string {
  if (m == null) return "";
  if (m < 1.5) return "bem perto, ";
  return `a ${spokenDistance(m)}, `;
}

export function describe(d: Detection): { key: string; text: string } {
  const where = d.position === "frente" ? "à frente" : `à ${d.position}`;
  return {
    key: `${d.label}-${d.position}`,
    text: `${d.label}, ${distanceText(d.distance_m)}${where}.`,
  };
}

/** Envia uma foto ao backend e recebe o texto lido (OCR). A 1ª chamada pode demorar (carrega o modelo). */
export async function readTextFromImage(base64Jpeg: string): Promise<string> {
  const res = await fetchWithTimeout(
    `${BACKEND_URL}/ocr`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image_base64: base64Jpeg }),
    },
    60000
  );
  if (!res.ok) throw new Error(`Backend respondeu ${res.status}`);
  const json = await res.json();
  return (json.text as string) ?? "";
}

/** Envia a gravação (m4a) ao backend e recebe o texto falado (Whisper). A 1ª chamada baixa o modelo e demora. */
export async function transcribeAudio(uri: string): Promise<string> {
  const form = new FormData();
  form.append("audio", { uri, name: "voz.m4a", type: "audio/m4a" } as any);
  const res = await fetchWithTimeout(`${BACKEND_URL}/transcribe`, { method: "POST", body: form }, 60000);
  if (!res.ok) throw new Error(`Backend respondeu ${res.status}`);
  const json = await res.json();
  return (json.text as string) ?? "";
}
