"""
Dicionário de objetos reconhecidos.

Para cada classe do modelo (COCO, usado pelo YOLO) guardamos:
  - nome em português (com artigo, para a frase ficar natural)
  - altura real aproximada em metros (usada para estimar a distância)
  - se é perigoso (o app avisa com mais urgência e vibra)
  - se faz parte da lista de objetos de AMBIENTE FECHADO

Esta é a "lista de objetos básicos" da sua ideia para ambientes fechados:
basta editar INDOOR_CLASSES / adicionar linhas aqui.
"""

# classe_coco: (nome_pt, altura_real_m, perigoso)
OBJECTS = {
    # --- Rua ---
    "person":        ("uma pessoa", 1.70, False),
    "bicycle":       ("uma bicicleta", 1.00, True),
    "car":           ("um carro", 1.50, True),
    "motorcycle":    ("uma moto", 1.20, True),
    "bus":           ("um ônibus", 3.00, True),
    "truck":         ("um caminhão", 3.00, True),
    "traffic light": ("um semáforo", 0.90, False),
    "fire hydrant":  ("um hidrante", 0.70, False),
    "stop sign":     ("uma placa de pare", 0.75, False),
    "bench":         ("um banco", 0.85, False),
    "dog":           ("um cachorro", 0.55, True),
    "cat":           ("um gato", 0.30, False),
    # --- Ambientes fechados ---
    "chair":         ("uma cadeira", 0.90, False),
    "couch":         ("um sofá", 0.85, False),
    "bed":           ("uma cama", 0.55, False),
    "dining table":  ("uma mesa", 0.75, False),
    "toilet":        ("um vaso sanitário", 0.75, False),
    "tv":            ("uma televisão", 0.50, False),
    "laptop":        ("um notebook", 0.25, False),
    "refrigerator":  ("uma geladeira", 1.75, False),
    "oven":          ("um forno", 0.60, False),
    "sink":          ("uma pia", 0.30, False),
    "potted plant":  ("um vaso de planta", 0.50, False),
    "backpack":      ("uma mochila", 0.45, False),
    "suitcase":      ("uma mala", 0.60, False),
    "bottle":        ("uma garrafa", 0.25, False),
    "cup":           ("um copo", 0.10, False),
    "book":          ("um livro", 0.25, False),
    "clock":         ("um relógio", 0.30, False),
    "microwave":     ("um micro-ondas", 0.30, False),
    "vase":          ("um vaso", 0.30, False),
    "handbag":       ("uma bolsa", 0.30, False),
    "umbrella":      ("um guarda-chuva", 0.90, False),
    # --- Objetos pessoais (Localizador): só são procurados sob demanda, não entram nos avisos ---
    "cell phone":    ("um celular", 0.15, False),
    "remote":        ("um controle remoto", 0.18, False),
    "scissors":      ("uma tesoura", 0.20, False),
    # modelo próprio (o COCO padrão NÃO tem):
    "keys":          ("chaves", 0.08, False),
    "wallet":        ("uma carteira", 0.10, False),
    # notas de dinheiro (modelo próprio): a altura é a da nota (~7 cm), então a distância é só aproximada
    "nota_2":        ("uma nota de 2 reais", 0.07, False),
    "nota_5":        ("uma nota de 5 reais", 0.07, False),
    "nota_10":       ("uma nota de 10 reais", 0.07, False),
    "nota_20":       ("uma nota de 20 reais", 0.07, False),
    "nota_50":       ("uma nota de 50 reais", 0.07, False),
    "nota_100":      ("uma nota de 100 reais", 0.07, False),
    "nota_200":      ("uma nota de 200 reais", 0.07, False),
    # --- Só aparecem se você treinar/usar um modelo próprio com estes nomes de classe ---
    # (o COCO padrão NÃO tem; veja ENXERGAR_MODEL em main.py e o README)
    "door":          ("uma porta", 2.10, False),
    "glass door":    ("uma porta de vidro", 2.10, True),
    "stairs":        ("uma escada", 1.00, True),
    "step":          ("um degrau", 0.18, True),
    "wall":          ("uma parede", 2.50, False),
    "window":        ("uma janela", 1.20, False),
    "elevator":      ("um elevador", 2.10, False),
    "pole":          ("um poste", 3.00, False),
    "hole":          ("um buraco", 0.30, True),
}

# Classes que o modo "ambiente fechado" reconhece (a lista de objetos básicos).
INDOOR_CLASSES = {
    "person", "chair", "couch", "bed", "dining table", "toilet", "tv", "laptop",
    "refrigerator", "oven", "microwave", "sink", "potted plant", "vase", "backpack",
    "handbag", "suitcase", "umbrella", "bottle", "cup", "book", "clock", "dog", "cat",
    # modelo próprio:
    "door", "glass door", "stairs", "step", "wall", "window", "elevator",
}

# Classes do modo rua.
OUTDOOR_CLASSES = {
    "person", "bicycle", "car", "motorcycle", "bus", "truck", "traffic light",
    "fire hydrant", "stop sign", "bench", "dog", "cat", "backpack", "potted plant",
    # modelo próprio:
    "door", "glass door", "stairs", "step", "pole", "hole",
}

# Coisas que se movem: são avisadas na hora, mas NÃO entram no mapa da sala.
DYNAMIC_CLASSES = {
    "person", "dog", "cat", "bicycle", "car", "motorcycle", "bus", "truck",
}
