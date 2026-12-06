import { INDOOR_FOV_DEG, INDOOR_MAP_RADIUS_M, MAP_FOV_DEG, MAP_RADIUS_M } from "./config";
import { angleDiff, bearingDeg, distanceM, sideLabel, spokenDistance } from "./geo";

export type MapFeature = {
  id: string;
  label: string; // em português, já com artigo ("um poste")
  lat: number;
  lon: number;
  priority: number; // menor = mais importante
};

type Tags = Record<string, string>;
type Rule = { match: (t: Tags) => boolean; label: string | ((t: Tags) => string); priority: number };

const named = (prefix: string, fallback: string) => (t: Tags) =>
  t.name ? `${prefix} ${t.name}` : fallback;

const RULES: Rule[] = [
  // ----- Rua -----
  { match: (t) => t.highway === "crossing", label: "uma faixa de pedestres", priority: 1 },
  { match: (t) => t.highway === "traffic_signals", label: "um semáforo", priority: 1 },
  { match: (t) => t.highway === "steps", label: "uma escada", priority: 1 },
  { match: (t) => t.railway === "level_crossing", label: "uma passagem de trem", priority: 0 },
  { match: (t) => t.traffic_calming !== undefined, label: "uma lombada", priority: 2 },
  { match: (t) => t.highway === "bus_stop", label: "um ponto de ônibus", priority: 3 },
  { match: (t) => t.man_made === "utility_pole", label: "um poste", priority: 4 },
  { match: (t) => t.highway === "street_lamp", label: "um poste de luz", priority: 4 },
  { match: (t) => t.amenity === "bench", label: "um banco", priority: 5 },
  { match: (t) => t.natural === "tree", label: "uma árvore", priority: 5 },
  { match: (t) => t.barrier === "bollard", label: "um bloqueio na calçada", priority: 3 },
  // ----- Ambiente fechado (shoppings, prédios públicos, estações...) -----
  { match: (t) => t.highway === "elevator", label: "um elevador", priority: 1 },
  { match: (t) => t.amenity === "toilets", label: "um banheiro", priority: 1 },
  { match: (t) => t.indoor === "door" || t.door !== undefined, label: "uma porta", priority: 2 },
  { match: (t) => t.entrance !== undefined, label: "uma entrada", priority: 2 },
  { match: (t) => t.amenity === "atm", label: "um caixa eletrônico", priority: 3 },
  { match: (t) => t.amenity === "pharmacy", label: named("a farmácia", "uma farmácia"), priority: 3 },
  { match: (t) => t.amenity === "bank", label: named("o banco", "um banco"), priority: 3 },
  { match: (t) => t.amenity === "restaurant", label: named("o restaurante", "um restaurante"), priority: 4 },
  { match: (t) => t.amenity === "cafe", label: named("a cafeteria", "uma cafeteria"), priority: 4 },
  { match: (t) => t.shop !== undefined && !!t.name, label: (t) => `a loja ${t.name}`, priority: 4 },
  { match: (t) => t.indoor === "room" && !!t.name, label: (t) => `a sala ${t.name}`, priority: 4 },
  { match: (t) => t.indoor === "corridor", label: "um corredor", priority: 5 },
];

const ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];

async function overpass(query: string): Promise<MapFeature[]> {
  for (const url of ENDPOINTS) {
    try {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 12000);
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: "data=" + encodeURIComponent(query),
        signal: ctl.signal,
      });
      clearTimeout(timer);
      if (!res.ok) continue;
      const json = await res.json();
      return parse(json.elements ?? []);
    } catch {
      // tenta o próximo servidor
    }
  }
  return [];
}

/** Rua: postes, faixas, semáforos, escadas... */
export function fetchNearby(lat: number, lon: number): Promise<MapFeature[]> {
  const r = MAP_RADIUS_M;
  return overpass(`
[out:json][timeout:15];
(
  node(around:${r},${lat},${lon})["highway"~"^(crossing|traffic_signals|bus_stop|street_lamp)$"];
  node(around:${r},${lat},${lon})["man_made"="utility_pole"];
  node(around:${r},${lat},${lon})["amenity"="bench"];
  node(around:${r},${lat},${lon})["natural"="tree"];
  node(around:${r},${lat},${lon})["barrier"="bollard"];
  node(around:${r},${lat},${lon})["traffic_calming"];
  node(around:${r},${lat},${lon})["railway"="level_crossing"];
  way(around:${r},${lat},${lon})["highway"="steps"];
);
out center 200;`);
}

/** Ambiente fechado: portas, elevadores, banheiros, lojas e salas cadastradas no OSM. */
export function fetchIndoor(lat: number, lon: number): Promise<MapFeature[]> {
  const r = INDOOR_MAP_RADIUS_M;
  return overpass(`
[out:json][timeout:15];
(
  node(around:${r},${lat},${lon})["door"];
  node(around:${r},${lat},${lon})["indoor"="door"];
  node(around:${r},${lat},${lon})["entrance"];
  node(around:${r},${lat},${lon})["highway"="elevator"];
  node(around:${r},${lat},${lon})["amenity"~"^(toilets|atm|pharmacy|bank|restaurant|cafe)$"];
  node(around:${r},${lat},${lon})["shop"]["name"];
  way(around:${r},${lat},${lon})["shop"]["name"];
  way(around:${r},${lat},${lon})["indoor"~"^(room|corridor)$"];
  way(around:${r},${lat},${lon})["highway"="steps"]["indoor"];
);
out center 150;`);
}

function parse(elements: any[]): MapFeature[] {
  const out: MapFeature[] = [];
  for (const el of elements) {
    const tags: Tags = el.tags ?? {};
    const rule = RULES.find((r) => r.match(tags));
    if (!rule) continue;
    const lat = el.lat ?? el.center?.lat;
    const lon = el.lon ?? el.center?.lon;
    if (lat == null || lon == null) continue;
    const label = typeof rule.label === "function" ? rule.label(tags) : rule.label;
    out.push({ id: `${el.type}/${el.id}`, label, lat, lon, priority: rule.priority });
  }
  return out;
}

export type Announcement = { key: string; text: string; distance: number };

/** Escolhe o que existe no "cone" à frente do usuário e transforma em frases. */
export function aheadAnnouncements(
  features: MapFeature[],
  lat: number,
  lon: number,
  heading: number,
  max = 2,
  indoor = false
): Announcement[] {
  const half = (indoor ? INDOOR_FOV_DEG : MAP_FOV_DEG) / 2;
  const items = features
    .map((f) => {
      const d = distanceM(lat, lon, f.lat, f.lon);
      const diff = angleDiff(bearingDeg(lat, lon, f.lat, f.lon), heading);
      return { f, d, diff };
    })
    .filter((x) => x.d > 3 && Math.abs(x.diff) <= half)
    .sort((a, b) => a.f.priority - b.f.priority || a.d - b.d)
    .slice(0, max);

  return items.map(({ f, d, diff }) => ({
    key: f.id,
    distance: d,
    text: `A ${spokenDistance(d)}, ${sideLabel(diff)}, tem ${f.label}.`,
  }));
}
