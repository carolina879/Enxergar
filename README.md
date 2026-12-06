# Enxergar — assistente de navegação por voz para pessoas cegas

O usuário abre o app, aponta a câmera para a frente e o app **fala** o que existe ao redor:

- **Perto (câmera + visão computacional):** "uma pessoa, a 3 metros, à frente."
- **Longe (GPS + bússola + mapa OpenStreetMap):** "A 200 metros, à frente, tem um poste."
- **Ambiente fechado:** reconhece móveis e eletrodomésticos pela câmera e **monta um mapa da sala** enquanto você anda ("a mesa ficou atrás de você, a 2 metros"). Quando o prédio está cadastrado no OpenStreetMap, também avisa portas, elevadores, banheiros e lojas.

## Estrutura

```
mobile/    App Expo (React Native + TypeScript)
  App.tsx          tela principal e loop de detecção
  src/config.ts    IP do backend, alcance do mapa, intervalos
  src/geo.ts       distância, rumo e ângulo entre pontos
  src/osm.ts       busca postes, faixas... (rua) e portas, elevadores, lojas... (prédios) no OpenStreetMap
  src/indoorMap.ts mapa da sala: guarda onde cada objeto foi visto e diz onde ele está agora
  src/steps.ts     conta passos pelo acelerômetro (posição dentro de casa, onde não há GPS)
  src/vision.ts    envia a foto ao backend e monta a frase
  src/speech.ts    voz (pt-BR) sem repetir o mesmo aviso
backend/   API Python (FastAPI + YOLO)
  main.py          /detect: detecta objetos, posição e distância estimada
  labels.py        nomes em português, alturas reais e lista de objetos de ambiente fechado
```

## Como rodar

### 1. Backend (no computador)

```bash
cd backend
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --host 0.0.0.0 --port 8000
```

Na primeira execução o modelo `yolov8n.pt` é baixado sozinho.

### 2. App (no celular)

1. Descubra o IP do computador na rede Wi-Fi (ex.: `192.168.0.10`) e coloque em `mobile/src/config.ts` (`BACKEND_URL`).
2. Instale o app **Expo Go** no celular (celular e computador na mesma rede).

```bash
cd mobile
npm install
npx expo start
```

3. Escaneie o QR code com o Expo Go.

## Como usar o app

- **Toque na tela:** inicia ou pausa.
- **Toque duplo:** "o que tem ao redor?": fala os objetos mais próximos (no modo fechado, usa o mapa da sala, inclusive o que ficou para trás).
- **Toque longo:** alterna entre **Rua** (mapa + GPS) e **Ambiente fechado** (câmera + mapa da sala + OSM indoor). Ao trocar, o mapa da sala é zerado.
- Objetos perigosos (carro, moto, bicicleta, cachorro) perto e no caminho geram vibração e aviso "Atenção!".
- O que foi falado também aparece escrito na tela (útil para quem tem baixa visão e para depurar).

### Se o app só mostra a câmera e não fala

Confira nesta ordem (o app agora diz o problema em voz alta e no texto da tela):

1. **"Não consegui conectar ao servidor"** → o IP em `mobile/src/config.ts` está errado, o backend não está rodando, ou celular e PC não estão na mesma rede. Teste `http://IP-DO-PC:8000/health` no navegador do celular.
2. **iPhone sem som** → o botão lateral de silêncio não corta mais a voz do app, mas confira o volume.
3. **Android sem voz** → em *Configurações > Idioma > Saída de texto para voz*, instale a voz **Português (Brasil)**.
4. **"Não reconheço nenhum objeto à frente"** → o servidor está ok, mas o modelo não achou nada da lista. Aproxime-se de algo comum (cadeira, pessoa, mesa) e boa iluminação.

## Como o mapa de ambiente fechado funciona

- **Mapa da sala (câmera):** cada objeto fixo visto (cadeira, mesa, sofá...) vira um ponto, usando a distância estimada, o ângulo do objeto na imagem e a bússola. Seus passos são contados pelo acelerômetro para saber onde você está. Pessoas, animais e veículos são avisados na hora, mas não entram no mapa (eles se mexem).
- **OSM indoor:** portas, elevadores, banheiros, caixas eletrônicos e lojas com nome, quando alguém cadastrou o prédio no OpenStreetMap. Em Belo Horizonte isso varia muito: shoppings maiores costumam ter algo, prédios comuns quase nunca.
- **Mapa pré-cadastrado, beacons ou QR codes** continuam sendo o próximo passo para lugares que você frequenta (casa, trabalho, universidade).

## Como funciona a distância

- **Câmera:** distância estimada = (foco × altura real do objeto) ÷ altura do objeto na imagem. As alturas reais estão em `labels.py`. É uma estimativa (erro de ~20–30%); ajuste `FOCAL_IN_IMAGE_HEIGHTS` em `main.py` medindo um objeto a distância conhecida.
- **Mapa:** o app pega a posição (GPS) e a direção (bússola/rumo), consulta o OpenStreetMap num raio de 250 m e fala só o que está dentro de um cone de 50° à frente.

## Limitações importantes (leia antes de testar na rua)

1. **Isto é um protótipo.** Não substitui bengala, cão-guia nem atenção de um acompanhante. Teste primeiro em ambiente controlado e, de preferência, **com pessoas cegas** participando do design desde o início.
2. **O COCO (modelo padrão do YOLO) não reconhece** portas, escadas, degraus, buracos, calçada rebaixada, poste, parede nem vidro. Para isso é preciso treinar/ajustar um modelo próprio (dá para começar com o Roboflow ou o próprio Ultralytics) com fotos dessas classes. O backend já está preparado: treine com os nomes `door`, `glass door`, `stairs`, `step`, `wall`, `window`, `elevator`, `pole`, `hole` e rode com `ENXERGAR_MODEL=/caminho/best.pt uvicorn main:app ...`; eles passam a ser falados e mapeados sem mudar mais nada.
3. **Postes e faixas do mapa dependem do OpenStreetMap**; se ninguém mapeou na sua região, o app não vai avisar. Em Belo Horizonte a cobertura é boa nas vias principais, mas varia por bairro.
4. **Precisão do GPS** é de ~5–10 m na rua e piora entre prédios. A bússola precisa de calibração. Por isso os avisos de mapa são aproximados.
5. **Ambientes fechados:** o GPS não funciona dentro de prédios. O mapa da sala depende de contagem de passos e bússola, que **acumulam erro** (alguns decímetros por passo; a bússola sofre interferência de metal e eletrônicos). Serve bem para uma sala ou apartamento, não para andar pelo shopping inteiro. Distâncias de objetos têm erro de ~20–30%. Nunca confie nele para saber se o caminho está livre: o app só fala "não reconheço nenhum objeto", nunca "caminho livre".
6. **Latência:** cada foto vai ao servidor; com Wi-Fi fica ~0,5–1 s. Para uso real, o ideal é rodar o modelo no próprio celular (TFLite/CoreML) e funcionar sem internet.
7. **Privacidade:** as fotos saem do celular. Use HTTPS e não guarde imagens no servidor (o código atual não guarda).

## Próximos passos sugeridos

1. Testar o fluxo completo em casa (modo ambiente fechado): ande pela sala olhando para os móveis, depois dê dois toques para ouvir o mapa. Teste também numa rua conhecida.
2. Treinar um modelo com classes de obstáculo (escada, buraco, porta, poste, degrau).
3. Rodar o modelo no celular (offline) com `react-native-fast-tflite` e um *development build* do Expo.
4. Adicionar comandos de voz ("o que tem à frente?") e navegação por rota (ex.: "vire à direita em 50 metros").
5. Usar também o OSM para descrever o entorno (nome da rua, cruzamentos, pontos de ônibus).

## Funcionalidades adicionadas

| Gesto / comando | O que faz |
|---|---|
| Deslizar para cima | Lê o texto da câmera em voz alta (OCR) |
| Deslizar para os lados | Escolhe o objeto pessoal a procurar (celular, mochila, garrafa...) |
| Deslizar para baixo | Procura o objeto escolhido enquanto você gira o celular |
| Segurar 2 dedos | Comando de voz: descreva o ambiente, repita, leia o texto, fale mais devagar/rápido, pare de falar, modo rua, ambiente fechado, procure o celular, iniciar, pausar, socorro |
| Segurar 3 dedos (2 s) | Botão de emergência: abre WhatsApp/SMS com a localização (configure `EMERGENCY_PHONE` em `config.ts`) |

- **Obstáculos próximos:** aviso urgente e vibração (1 pulso esquerda, 2 direita, 3 frente).
- **Modo silencioso inteligente:** só fala o que é novo, o que chegou mais perto, ou como lembrete (`SMART_*` em `config.ts`).
- **Modelo próprio opcional:** coloque `custom.pt` em `backend/` (veja `treino/GUIA.md`) para escada, degrau, buraco, porta de vidro, chaves, carteira e notas de dinheiro.
