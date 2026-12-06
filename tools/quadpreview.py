import json, sys
from PIL import Image
D='puppets/tiger'; r=json.load(open(f'{D}/rig.json'))
def render(face=None, ang={}):
    W,H=r['size']; c=Image.new('RGBA',(W+200,H+200),(200,200,210,255))
    for n in r['order']:
        L=r['layers'][n]; im=Image.open(f"{D}/{L['file']}").convert('RGBA'); px,py=L['pivot']
        big=Image.new('RGBA',(W+200,H+200))
        if n=='head' and face:
            F=r['faces'][face]; im=Image.open(f"{D}/{F['file']}").convert('RGBA'); k=r['head']['diameter']/F['diameter']
            im=im.resize((int(im.width*k),int(im.height*k))); big.alpha_composite(im,(int(px-F['pivot'][0]*k+100),int(py-F['pivot'][1]*k+100)))
        else: big.alpha_composite(im,(L['box'][0]+100,L['box'][1]+100))
        a=ang.get(n,0)
        if a: big=big.rotate(-a,center=(px+100,py+100))
        c.alpha_composite(big)
    return c
faces=[None]+list(r['faces'])
ims=[render(f) for f in faces]+[render('roar',{'legF1':30,'legF2':-25,'legB1':-30,'legB2':25,'tail':-20,'head':8})]
w=ims[0].width//3;h=ims[0].height//3
s=Image.new('RGB',(w*4,h*2),'white')
for i,im in enumerate(ims): s.paste(im.resize((w,h)).convert('RGB'),((i%4)*w,(i//4)*h))
s.save(sys.argv[1])
