import { ROOM_MERGE_DIST_M, STEP_LENGTH_M } from "./config";
import { angleDiff, spokenDistance } from "./geo";

/**
 * Mapa da sala feito durante o uso (sem GPS):
 *  - a posição do usuário é estimada contando passos na direção da bússola;
 *  - cada objeto visto pela câmera vira um ponto (x = leste, y = norte, em metros,
 *    com origem onde o usuário começou).
 * Assim o app consegue dizer "a mesa ficou atrás de você" mesmo depois de virar.
 * Erro esperado: alguns decímetros por passo; serve para uma sala/apartamento.
 */
export type RoomItem = { label: string; x: number; y: number; hits: number; seenAt: number };

const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

export function relativeWord(diff: number): string {
  const a = Math.abs(diff);
  if (a < 35) return "à frente";
  if (a > 145) return "atrás de você";
  return diff > 0 ? "à sua direita" : "à sua esquerda";
}

export class RoomMap {
  x = 0;
  y = 0;
  items: RoomItem[] = [];

  reset() {
    this.x = 0;
    this.y = 0;
    this.items = [];
  }

  addStep(headingDeg: number, lengthM = STEP_LENGTH_M) {
    this.x += lengthM * Math.sin(rad(headingDeg));
    this.y += lengthM * Math.cos(rad(headingDeg));
  }

  /** Registra um objeto visto. Retorna true se for um objeto novo no mapa. */
  observe(
    label: string,
    distanceM: number,
    angleOffsetDeg: number,
    headingDeg: number,
    now = Date.now()
  ): boolean {
    const bearing = headingDeg + angleOffsetDeg;
    const ox = this.x + distanceM * Math.sin(rad(bearing));
    const oy = this.y + distanceM * Math.cos(rad(bearing));

    const same = this.items.find(
      (i) => i.label === label && Math.hypot(i.x - ox, i.y - oy) <= ROOM_MERGE_DIST_M
    );
    if (same) {
      // média móvel: a posição vai ficando mais precisa a cada vez que é vista
      same.x = (same.x * same.hits + ox) / (same.hits + 1);
      same.y = (same.y * same.hits + oy) / (same.hits + 1);
      same.hits += 1;
      same.seenAt = now;
      return false;
    }
    this.items.push({ label, x: ox, y: oy, hits: 1, seenAt: now });
    return true;
  }

  /** Objetos conhecidos, do mais perto ao mais longe, relativos a onde o usuário está agora. */
  around(headingDeg: number, max = 5) {
    return this.items
      .map((item) => {
        const dx = item.x - this.x;
        const dy = item.y - this.y;
        const d = Math.hypot(dx, dy);
        const bearing = (deg(Math.atan2(dx, dy)) + 360) % 360;
        return { item, d, diff: angleDiff(bearing, headingDeg) };
      })
      .sort((a, b) => a.d - b.d)
      .slice(0, max);
  }

  describeAround(headingDeg: number, max = 5): string {
    const list = this.around(headingDeg, max);
    if (!list.length) return "";
    const parts = list.map(
      ({ item, d, diff }) => `${item.label}, a ${spokenDistance(d)}, ${relativeWord(diff)}`
    );
    return `Ao redor: ${parts.join(". ")}.`;
  }
}
