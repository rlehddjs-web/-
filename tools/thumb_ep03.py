import sys
from PIL import Image, ImageDraw, ImageFont
im = Image.open(sys.argv[1]).convert('RGB').resize((1080, 1920))
d = ImageDraw.Draw(im); F = 'fonts/NanumSquareRoundEB.ttf'
def txt(s, y, size, fill, stroke=14):
    f = ImageFont.truetype(F, size); w = d.textlength(s, font=f)
    d.text(((1080 - w) / 2, y), s, font=f, fill=fill, stroke_width=stroke, stroke_fill='#1b1020')
txt('왕의 가마가 부서진 날', 120, 76, 'white', 10)
txt('조선 최고 천재가', 230, 120, '#ffd23a', 12)
txt('사라졌다', 380, 190, '#ff5c4d')
txt('기록에서 이름이 지워진', 1560, 66, 'white', 9)
txt('노비 출신 발명가', 1650, 74, '#ffd23a', 10)
im.save(sys.argv[2])
