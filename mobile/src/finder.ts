import { FIND_CUSTOM_MODEL } from "./config";

// cls = nome da classe no modelo (COCO); name = como o app fala.
// "custom" = só existe em modelo próprio (veja FIND_CUSTOM_MODEL em config.ts).
const ALL = [
  { cls: "cell phone", name: "celular", custom: false },
  { cls: "remote", name: "controle remoto", custom: false },
  { cls: "backpack", name: "mochila", custom: false },
  { cls: "handbag", name: "bolsa", custom: false },
  { cls: "bottle", name: "garrafa", custom: false },
  { cls: "cup", name: "copo", custom: false },
  { cls: "book", name: "livro", custom: false },
  { cls: "laptop", name: "notebook", custom: false },
  { cls: "umbrella", name: "guarda-chuva", custom: false },
  { cls: "scissors", name: "tesoura", custom: false },
  { cls: "keys", name: "chaves", custom: true },
  { cls: "wallet", name: "carteira", custom: true },
  { cls: "nota_2,nota_5,nota_10,nota_20,nota_50,nota_100,nota_200", name: "dinheiro", custom: true },
];

export function findableList() {
  return ALL.filter((o) => !o.custom || FIND_CUSTOM_MODEL);
}
