import { findableList } from "./finder";

export type Command =
  | { type: "describe" | "repeat" | "read" | "slower" | "faster" | "stop" | "outdoor" | "indoor" | "start" | "pause" | "help" | "emergency" }
  | { type: "find"; index: number };

/** minúsculas, sem acento nem pontuação: "Leia o texto!" -> "leia o texto" */
const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** true se alguma das palavras/frases aparece inteira no texto */
const has = (t: string, ...phrases: string[]) => phrases.some((p) => ` ${t} `.includes(` ${p} `));

const ALIASES: Record<string, string> = {
  telefone: "celular",
  computador: "notebook",
  sombrinha: "guarda chuva",
  chave: "chaves",
};

export function parseCommand(raw: string): Command | null {
  const t = norm(raw);
  if (!t) return null;

  if (has(t, "socorro", "emergencia", "me ajuda", "preciso de ajuda", "chame ajuda", "pedir ajuda")) return { type: "emergency" };

  // "quanto é essa nota", "que nota é essa"
  if (has(t, "dinheiro", "cedula", "nota", "notas") && has(t, "qual", "quanto", "que", "identifique", "identificar", "essa", "esta")) {
    const money = findableList().findIndex((o) => o.name === "dinheiro");
    if (money >= 0) return { type: "find", index: money };
  }

  // "onde estão minhas chaves", "procure o celular"
  if (has(t, "procure", "procura", "procurar", "ache", "achar", "encontre", "encontrar", "cade", "onde esta", "onde estao", "onde fica", "onde ficou")) {
    let tt = t;
    for (const [a, b] of Object.entries(ALIASES)) tt = tt.replace(new RegExp(`\\b${a}\\b`), b);
    const index = findableList().findIndex((o) => ` ${tt} `.includes(` ${norm(o.name)} `));
    if (index >= 0) return { type: "find", index };
  }

  if (has(t, "mais devagar", "devagar", "mais lento", "mais lenta")) return { type: "slower" };
  if (has(t, "mais rapido", "mais rapida", "mais depressa", "acelera", "acelere")) return { type: "faster" };
  if (has(t, "pare", "para de falar", "silencio", "cala", "quieto", "chega")) return { type: "stop" };
  if (has(t, "repita", "repete", "repetir", "de novo", "ultima", "ultima informacao")) return { type: "repeat" };
  if (has(t, "modo rua", "na rua", "para a rua")) return { type: "outdoor" };
  if (has(t, "ambiente fechado", "dentro de casa", "modo casa", "em casa", "modo fechado")) return { type: "indoor" };
  if (has(t, "leia", "ler", "texto", "leitura", "placa")) return { type: "read" };
  if (has(t, "descreva", "descreve", "descrever", "o que tem", "o que ha", "ao redor", "em volta", "ambiente")) return { type: "describe" };
  if (has(t, "iniciar", "inicia", "comece", "comecar", "continue", "continuar", "retomar", "ativar")) return { type: "start" };
  if (has(t, "pausar", "pause", "pausa", "desativar")) return { type: "pause" };
  if (has(t, "ajuda", "comandos", "o que voce faz")) return { type: "help" };
  return null;
}
