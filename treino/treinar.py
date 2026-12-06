"""
Treina o modelo próprio do Enxergar (fine-tuning a partir do YOLOv8).

Rodar (de preferência no Google Colab com GPU; na CPU leva horas):
    pip install ultralytics
    python treinar.py

No fim, copie  runs/detect/enxergar/weights/best.pt  para  backend/custom.pt  e reinicie o backend.
"""
from ultralytics import YOLO

model = YOLO("yolov8s.pt")  # parte do modelo já treinado no COCO
model.train(
    data="data.yaml",
    epochs=100,
    imgsz=640,
    batch=16,
    patience=20,  # para sozinho se parar de melhorar
    name="enxergar",
    # fotos feitas andando: tremidas, com luz ruim. O treino já aplica variações de cor/escala/espelho.
)
print(model.val())  # mAP no conjunto de validação
