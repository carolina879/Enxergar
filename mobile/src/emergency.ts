import * as Location from "expo-location";
import { Linking, Platform } from "react-native";
import { EMERGENCY_CHANNEL, EMERGENCY_MESSAGE, EMERGENCY_PHONE } from "./config";

export type EmergencyResult = "ok" | "no-contact" | "error";

/**
 * Abre o WhatsApp (ou SMS) com a mensagem e o link da localização já escritos.
 * O Android/iOS não deixa um app enviar mensagem sozinho: a pessoa precisa tocar em "enviar".
 */
export async function sendEmergency(last: { lat: number; lon: number } | null): Promise<EmergencyResult> {
  if (!EMERGENCY_PHONE) return "no-contact";

  let pos = last;
  try {
    const cur = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      new Promise<null>((r) => setTimeout(() => r(null), 6000)),
    ]);
    if (cur) pos = { lat: cur.coords.latitude, lon: cur.coords.longitude };
  } catch {
    // usa a última posição conhecida
  }

  const where = pos ? `https://maps.google.com/?q=${pos.lat},${pos.lon}` : "(não consegui obter a localização)";
  const body = `${EMERGENCY_MESSAGE} ${where}`;
  const url =
    EMERGENCY_CHANNEL === "whatsapp"
      ? `https://wa.me/${EMERGENCY_PHONE}?text=${encodeURIComponent(body)}`
      : `sms:${EMERGENCY_PHONE}${Platform.OS === "ios" ? "&" : "?"}body=${encodeURIComponent(body)}`;
  try {
    await Linking.openURL(url);
    return "ok";
  } catch {
    return "error";
  }
}
