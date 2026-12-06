
import base64
import io
import math
import os
import time
from typing import Optional

from fastapi import FastAPI, File, HTTPException, UploadFile
from PIL import Image, ImageOps
from pydantic import BaseModel
from ultralytics import YOLO

from labels import DYNAMIC_CLASSES, INDOOR_CLASSES, OBJECTS, OUTDOOR_CLASSES

app = FastAPI(title="Enxergar - Visão")

# yolov8n é leve e roda até em CPU. Troque por yolov8s/m para mais precisão.
# Para usar um modelo próprio (com portas, escadas, degraus...), aponte para os pesos:
#   ENXERGAR_MODEL=/caminho/best.pt uvicorn main:app --host 0.0.0.0 --port 8000
model = YOLO(os.getenv("ENXERGAR_MODEL", "yolov8n.pt"))

# Modelo próprio (opcional) para o que o COCO não tem: escada, degrau, buraco, porta de vidro,
# chaves, carteira, notas de dinheiro... Treine (veja a pasta treino/), salve como backend/custom.pt
# (ou aponte com ENXERGAR_MODEL_CUSTOM) e reinicie. Sem o arquivo, tudo segue como antes.
_custom_path = os.getenv("ENXERGAR_MODEL_CUSTOM", "custom.pt")
custom_model = YOLO(_custom_path) if os.path.exists(_custom_path) else None
print("Modelo próprio:", _custom_path if custom_model else "não encontrado (usando só o COCO)")

# Fotos de celular são enormes (12 MP). O YOLO trabalha em ~640 px, então reduzir antes é de graça e muito mais rápido.
MAX_IMAGE_SIDE = 960

# Distância focal aproximada em "alturas de imagem" para câmeras de celular
# (~55-60° de campo de visão vertical). Calibre com uma foto de algo a distância conhecida.
FOCAL_IN_IMAGE_HEIGHTS = 0.9

# Dentro de casa há muitos objetos parcialmente escondidos: aceitamos confiança menor.
MIN_CONFIDENCE_OUTDOOR = 0.40
MIN_CONFIDENCE_INDOOR = 0.30
# Localizador de objetos pessoais: aceita confiança menor, pois o objeto é pequeno.
MIN_CONFIDENCE_FIND = 0.25
MAX_DISTANCE_M = 15.0
MAX_RESULTS = 8


class DetectRequest(BaseModel):
    image_base64: str
    indoor: bool = False
    find: Optional[str] = None  # classe procurada (ex.: "cell phone"); ignora o filtro de modo


class Detection(BaseModel):
    label: str
    position: str
    angle_deg: float  # desvio horizontal do centro da imagem (+ = direita)
    static: bool  # False = pessoa/animal/veículo (não entra no mapa da sala)
    distance_m: Optional[float]
    danger: bool
    confidence: float


def estimate_distance(real_height_m: float, bbox_height_px: float, image_height_px: int) -> Optional[float]:
    if bbox_height_px < 8:
        return None
    focal_px = FOCAL_IN_IMAGE_HEIGHTS * image_height_px
    d = focal_px * real_height_m / bbox_height_px
    return round(min(d, MAX_DISTANCE_M), 1)


def horizontal_position(x_center: float, image_width: int) -> str:
    r = x_center / image_width
    if r < 0.35:
        return "esquerda"
    if r > 0.65:
        return "direita"
    return "frente"


def horizontal_angle(x_center: float, image_width: int, image_height: int) -> float:
    """Ângulo (graus) do objeto em relação ao eixo da câmera, usando a mesma focal da distância."""
    focal_px = FOCAL_IN_IMAGE_HEIGHTS * image_height
    return round(math.degrees(math.atan((x_center - image_width / 2) / focal_px)), 1)


@app.get("/health")
def health():
    return {"ok": True}


@app.post("/detect")
def detect(req: DetectRequest):
    try:
        raw = base64.b64decode(req.image_base64)
        img = Image.open(io.BytesIO(raw))
        # Fotos de celular costumam vir "deitadas" com uma marca EXIF de rotação.
        # Sem isto o YOLO vê tudo de lado (quase não detecta) e esquerda/direita ficam erradas.
        img = ImageOps.exif_transpose(img).convert("RGB")
    except Exception:
        raise HTTPException(status_code=400, detail="imagem inválida")
    t0 = time.perf_counter()
    img.thumbnail((MAX_IMAGE_SIDE, MAX_IMAGE_SIDE))
    w, h = img.size
    allowed = INDOOR_CLASSES if req.indoor else OUTDOOR_CLASSES
    min_conf = MIN_CONFIDENCE_INDOOR if req.indoor else MIN_CONFIDENCE_OUTDOOR
    if req.find:
        allowed = set(req.find.split(","))  # uma classe ou várias separadas por vírgula
        min_conf = MIN_CONFIDENCE_FIND

    results = [model.predict(img, conf=min_conf, verbose=False)[0]]
    if custom_model is not None:
        results.append(custom_model.predict(img, conf=min_conf, verbose=False)[0])

    detections: list[Detection] = []
    for result in results:
        names = result.names
        for box in result.boxes:
            cls_name = names[int(box.cls[0])]
            if cls_name not in allowed or cls_name not in OBJECTS:
                continue
            label_pt, real_h, dangerous = OBJECTS[cls_name]
            x1, y1, x2, y2 = box.xyxy[0].tolist()
            dist = estimate_distance(real_h, y2 - y1, h)
            xc = (x1 + x2) / 2
            pos = horizontal_position(xc, w)

            # Perigo só vale se estiver perto e no caminho.
            is_danger = bool(dangerous and dist is not None and dist < 6 and pos == "frente")

            detections.append(
                Detection(
                    label=label_pt,
                    position=pos,
                    angle_deg=horizontal_angle(xc, w, h),
                    static=cls_name not in DYNAMIC_CLASSES,
                    distance_m=dist,
                    danger=is_danger,
                    confidence=round(float(box.conf[0]), 2),
                )
            )

    detections.sort(key=lambda d: (not d.danger, d.distance_m if d.distance_m is not None else 99))
    print(f"/detect: {len(detections)} objeto(s) em {(time.perf_counter() - t0) * 1000:.0f} ms")
    return {"detections": [d.model_dump() for d in detections[:MAX_RESULTS]]}


# ---------- Leitor de textos (OCR) ----------
# O modelo é carregado só na primeira leitura (baixa os pesos na 1ª vez; depois é rápido).
_reader = None


def get_reader():
    global _reader
    if _reader is None:
        import easyocr

        _reader = easyocr.Reader(["pt", "en"], gpu=False)
    return _reader


class OcrRequest(BaseModel):
    image_base64: str


@app.post("/ocr")
def ocr(req: OcrRequest):
    try:
        raw = base64.b64decode(req.image_base64)
        img = ImageOps.exif_transpose(Image.open(io.BytesIO(raw))).convert("RGB")
    except Exception:
        raise HTTPException(status_code=400, detail="imagem inválida")
    img.thumbnail((1600, 1600))
    w, h = img.size

    import numpy as np

    items = []
    for box, text, conf in get_reader().readtext(np.array(img)):
        if conf < 0.4 or not text.strip():
            continue
        yc = sum(p[1] for p in box) / 4
        x0 = min(p[0] for p in box)
        items.append((round(yc / max(h * 0.03, 12)), x0, text.strip()))

    # ordem de leitura: de cima para baixo, da esquerda para a direita
    items.sort(key=lambda i: (i[0], i[1]))
    return {"text": " ".join(i[2] for i in items)}


# ---------- Comandos de voz (Whisper) ----------
# Modelo carregado só no 1º uso (baixa os pesos nessa vez). Troque com ENXERGAR_WHISPER=base (mais rápido)
# ou medium (mais preciso).
_whisper = None
VOICE_PROMPT = (
    "Comandos: descreva o ambiente, repita a última informação, leia o texto, fale mais devagar, "
    "fale mais rápido, pare de falar, modo rua, ambiente fechado, procure o celular, iniciar, pausar."
)


def get_whisper():
    global _whisper
    if _whisper is None:
        from faster_whisper import WhisperModel

        _whisper = WhisperModel(os.getenv("ENXERGAR_WHISPER", "small"), device="cpu", compute_type="int8")
    return _whisper


@app.post("/transcribe")
def transcribe(audio: UploadFile = File(...)):
    import tempfile

    suffix = os.path.splitext(audio.filename or "")[1] or ".m4a"
    with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as f:
        f.write(audio.file.read())
        path = f.name
    try:
        segments, _ = get_whisper().transcribe(
            path, language="pt", initial_prompt=VOICE_PROMPT, beam_size=1, vad_filter=True
        )
        text = " ".join(s.text.strip() for s in segments).strip()
    except Exception:
        raise HTTPException(status_code=500, detail="falha ao transcrever")
    finally:
        try:
            os.remove(path)
        except OSError:
            pass
    return {"text": text}
