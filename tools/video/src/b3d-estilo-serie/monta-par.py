# Monta a folha-par: cola o boneco 2D (recortado da metade ESQUERDA de out/boneco3d/pagina/m/par-N.jpg)
# nos cartões da esquerda de out/b3d-estilo-serie/par-3d.png (a folha "par" da entrada.tsx, só com o 3D).
#   python src/b3d-estilo-serie/monta-par.py    (rodar de tools/video)
from PIL import Image, ImageDraw

BASE = 'out/b3d-estilo-serie/'
PARES = 'out/boneco3d/pagina/m/'
# caixas iguais às de Quadro.tsx → PAR_CAIXAS
X2D, W, Y0, H, GAP, ROT = 36, 500, 150, 570, 8, 46
# recortes (x0, y0, x1, y1) na imagem do par (1088 × 960; a metade 2D é x < 544), mesma proporção da caixa
ALVO_W, ALVO_H = W - 8, H - ROT - 4
RECORTES = [
    ('par-0.jpg', (40, 236, 360, 576)),   # pensando: atrás da bancada da cozinha
    ('par-3.jpg', (95, 368, 415, 708)),   # corrida: vindo pra câmera
    ('par-4.jpg', (145, 360, 465, 700)),  # rosca: dois halteres, de 3/4
]

folha = Image.open(BASE + 'par-3d.png').convert('RGB')
for i, (arq, cx) in enumerate(RECORTES):
    im = Image.open(PARES + arq).convert('RGB')
    x0, y0, x1, y1 = cx
    # mantém a proporção da caixa (corta o excesso no meio)
    w, h = x1 - x0, y1 - y0
    k = ALVO_W / ALVO_H
    if w / h > k:
        nw = round(h * k)
        x0 += (w - nw) // 2
        x1 = x0 + nw
    else:
        nh = round(w / k)
        y0 += (h - nh) // 2
        y1 = y0 + nh
    rec = im.crop((x0, y0, x1, y1)).resize((ALVO_W, ALVO_H), Image.LANCZOS)
    y = Y0 + i * (H + GAP)
    mask = Image.new('L', (ALVO_W, ALVO_H), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, ALVO_W - 1, ALVO_H - 1), radius=14, fill=255)
    folha.paste(rec, (X2D + 4, y + 4), mask)
folha.save(BASE + 'folha-par.png')
print('ok', BASE + 'folha-par.png')
