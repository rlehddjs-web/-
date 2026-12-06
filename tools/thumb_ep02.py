import sys
from PIL import Image, ImageDraw, ImageFont
im = Image.open(sys.argv[1]).convert('RGB').resize((1080, 1920))
d = ImageDraw.Draw(im); F = 'fonts/NanumSquareRoundEB.ttf'
def txt(s, y, size, fill, stroke=14):
    f = ImageFont.truetype(F, size); w = d.textlength(s, font=f)
    d.text(((1080 - w) / 2, y), s, font=f, fill=fill, stroke_width=stroke, stroke_fill='#1b1020')
txt('조선의 특수부대', 120, 76, 'white', 10)
txt('이것만', 230, 190, '#ffd23a')
txt('잡았다?!', 440, 190, '#ffd23a')
txt('합격하면 전쟁터가 아니라', 1560, 66, 'white', 9)
txt('산으로 갔던 군인들', 1650, 74, '#ff7b5c', 10)
im.save(sys.argv[2])
