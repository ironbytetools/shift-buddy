import sys
from PIL import Image, ImageDraw
BG=(14,17,22);ACC=(43,184,214);ON=(4,34,42);LINE=(42,49,60)
def draw(size,pad_frac,path):
    im=Image.new("RGB",(size,size),BG);d=ImageDraw.Draw(im)
    p=int(size*pad_frac);w=size-2*p
    unit=w/8
    for row in range(3):
        for col in range(3-row):
            x0=p+unit*(1+col*2+row);y0=p+unit*(5-row*2)
            d.rectangle([x0,y0,x0+unit*1.8,y0+unit*1.8],fill=ACC if row==0 or col==0 else LINE)
    d.rectangle([p,p+unit*7,p+w,p+unit*7.4],fill=ACC)
    im.save(path)
out=sys.argv[1]
draw(192,.12,out+"/icon-192.png");draw(512,.12,out+"/icon-512.png");draw(512,.22,out+"/icon-maskable-512.png");draw(180,.12,out+"/apple-touch-icon.png")
