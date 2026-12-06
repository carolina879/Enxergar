# Como montar o dataset do Enxergar

## O que fotografar (comece pela segurança)
| Prioridade | Classes (nome exato) | Fotos por classe |
|---|---|---|
| 1 | `stairs`, `step`, `hole`, `glass door` | 300 a 500 (ideal 1.000) |
| 2 | `door`, `pole`, `elevator` | 300 |
| 3 | `keys`, `wallet` | 500 (chaves: o dobro) |
| 4 | `nota_2` ... `nota_200` | 150 por nota, de frente, dobradas, na mão, na mesa |

Mais 10% a 15% de fotos **sem nenhum objeto** (corredor vazio, calçada lisa).

## Como fotografar
- Na altura do peito, apontando para a frente, **andando** (com tremido natural).
- Perto e longe, de lado, com pouca luz, contraluz, sol forte, sombra, chuva.
- Lugares reais: calçadas quebradas, escadas de prédios públicos, portas de vidro de shopping, degraus sem sinalização.
- Evite 50 fotos quase iguais do mesmo lugar: variedade vale mais que quantidade.

## Anotar
Use Roboflow, CVAT ou Label Studio: desenhe uma caixa em cada objeto e exporte em formato **YOLOv8**.
Use a pré-anotação automática da ferramenta e só corrija.

## Separar treino e validação
80% / 20%, **por lugar**, não por foto (senão a mesma escada aparece nos dois e a nota fica falsamente alta).

## Treinar
1. Coloque as pastas `images/` e `labels/` em `dataset/`, ao lado do `data.yaml`.
2. Rode `python treinar.py` (Colab com GPU é o ideal).
3. Pegue `runs/detect/enxergar/weights/best.pt`, renomeie para `custom.pt` e coloque em `backend/`.
4. Reinicie o backend. Ele mostra "Modelo próprio: custom.pt" ao iniciar.
5. Para chaves, carteira e dinheiro aparecerem no localizador, mude `FIND_CUSTOM_MODEL` para `true` em `mobile/src/config.ts`.

## Dinheiro por voz
Com o modelo treinado e `FIND_CUSTOM_MODEL = true`, segure a tela com dois dedos e diga
"que nota é essa?" ou "quanto é essa nota?".
