O que faz
Detecta objetos pela câmera e avisa por voz: "uma pessoa, a 3 metros, à frente".
Alerta obstáculos próximos com aviso e vibração.
Funciona em modo rua (GPS, bússola e OpenStreetMap) e em modo ambiente fechado (mapa da sala).
Lê textos pela câmera (OCR) e aceita comandos de voz.
Como funciona

O app (Expo) tira fotos, envia ao backend (FastAPI + YOLO) no computador, recebe os objetos detectados e fala o resultado.

mobile/    App Expo (React Native + TypeScript)
backend/   API Python (FastAPI + YOLO)
treino/    Guia para treinar um modelo próprio (opcional)
Como rodar

Requisitos: Python 3.10+, Node.js (LTS) e o app Expo Go no celular. Celular e computador na mesma rede Wi-Fi.

1. Backend (terminal 1)
bash
cd backend
python -m venv .venv

Windows (PowerShell):

powershell
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn main:app --host 0.0.0.0 --port 8000

Mac/Linux:

bash
source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --host 0.0.0.0 --port 8000

Teste em http://localhost:8000/health. Deve aparecer {"ok": true}. Deixe este terminal aberto.

2. App (terminal 2)
Descubra o IPv4 do computador (ipconfig no Windows) e coloque em mobile/src/config.ts, com a porta:
ts
export const BACKEND_URL = "http://192.168.0.10:8000";
Rode:
bash
cd mobile
npm install
npx expo start
Escaneie o QR code com o Expo Go.
Problemas comuns
"Sem conexão com o servidor": confira se o backend está rodando, se o IP em config.ts está certo e com :8000, e se http://IP-DO-PC:8000/health abre no navegador do celular. Se não abrir, libere a porta 8000 no firewall do Windows.
Primeira leitura de texto ou comando de voz demora: o backend baixa os modelos na primeira vez. Tente de novo depois que terminar.
Windows bloqueia pip.exe ou uvicorn.exe: use sempre python -m pip e python -m uvicor