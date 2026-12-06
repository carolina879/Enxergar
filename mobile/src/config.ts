// Troque pelo IP do computador que roda o backend (mesma rede Wi-Fi do celular).
export const BACKEND_URL = "http://192.168.15.9:8000";

// Tempo máximo de espera por resposta do servidor (ms). Sem isso, um IP errado "trava" o app.
export const REQUEST_TIMEOUT_MS = 15000;

// ---------- RUA (mapa OpenStreetMap) ----------
export const MAP_RADIUS_M = 250;
export const MAP_FOV_DEG = 50;
export const MAP_REFRESH_MS = 15000;

// ---------- AMBIENTE FECHADO ----------
// Raio e abertura para pontos do OSM "indoor" (portas, elevadores, banheiros, lojas...).
export const INDOOR_MAP_RADIUS_M = 80;
export const INDOOR_FOV_DEG = 120;
export const INDOOR_REFRESH_MS = 30000;
// Mapa da sala feito com a câmera: comprimento médio do passo e distância para juntar
// duas detecções do mesmo objeto como sendo o mesmo.
export const STEP_LENGTH_M = 0.7;
export const ROOM_MERGE_DIST_M = 1.2;
export const ROOM_MAX_OBJECT_DIST_M = 12;
export const ROOM_MIN_CONFIDENCE = 0.45;

// ---------- Geral ----------
export const VISION_INTERVAL_MS = 2500;
// Tempo mínimo para repetir o mesmo aviso (ms)
export const REPEAT_COOLDOWN_MS = 12000;
// Se nada for detectado por este tempo, o app avisa (silêncio total confunde).
export const IDLE_ANNOUNCE_MS = 15000;

// Modo inicial: true = começa em RUA, false = começa em AMBIENTE FECHADO.
export const USE_MAP_BY_DEFAULT = false;

// ---------- Alerta de obstáculo próximo ----------
// Distância (m) abaixo da qual qualquer objeto vira alerta urgente com vibração.
export const OBSTACLE_FRONT_M = 2.0;
export const OBSTACLE_SIDE_M = 1.0;
// Tempo mínimo entre vibrações (ms), para não vibrar a cada ciclo.
export const OBSTACLE_HAPTIC_COOLDOWN_MS = 3000;

// ---------- Localizador de objetos pessoais ----------
// Só ligue (true) se usar um modelo próprio treinado com "keys" e "wallet" (ENXERGAR_MODEL).
export const FIND_CUSTOM_MODEL = false;
// Quantas tentativas de foto (uma a cada ~3 s) antes de desistir.
export const FIND_ATTEMPTS = 10;

// ---------- Botão de emergência ----------
// Número com código do país e DDD, só dígitos. Ex.: "5531999999999". Vazio = desligado.
export const EMERGENCY_PHONE = "";
// "whatsapp" ou "sms". Nos dois casos o app abre a mensagem pronta e a pessoa toca em enviar.
export const EMERGENCY_CHANNEL: "whatsapp" | "sms" = "whatsapp";
export const EMERGENCY_MESSAGE = "Preciso de ajuda! Esta é minha localização:";
// Tempo (ms) segurando 3 dedos na tela para acionar.
export const EMERGENCY_HOLD_MS = 2000;

// ---------- Modo silencioso inteligente ----------
// true = só fala o que é novo, o que se aproximou ou o que foi lembrado de tempos em tempos.
export const SMART_QUIET = true;
// Se o objeto sumiu da câmera por este tempo (ms), ao voltar é "novo" de novo.
export const SMART_FORGET_MS = 6000;
// Fala de novo se o objeto ficou pelo menos tanto mais perto (m) do que no último aviso.
export const SMART_APPROACH_M = 1.0;
// Lembrete de um objeto que continua lá, parado (ms).
export const SMART_REMIND_MS = 45000;
