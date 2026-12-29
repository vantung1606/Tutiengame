"""Vẽ atlas vải 2048 cho y phục (hoa văn mây, hồi văn, viền kim tuyến). RGB = màu, A = độ bóng/kim loại."""
import sys,math,os
import numpy as np,cairocffi as cairo,cv2
S=2048
def hexc(h):h=h.lstrip('#');return tuple(int(h[i:i+2],16)/255 for i in(0,2,4))
def mix(a,b,t):return tuple(x+(y-x)*t for x,y in zip(a,b))
def paint(name,p,out,size=S):
    sf=cairo.ImageSurface(cairo.FORMAT_ARGB32,S,S);c=cairo.Context(sf)
    gl=cairo.ImageSurface(cairo.FORMAT_A8,S,S);g=cairo.Context(gl)
    main,main2,trim,trimd,inner,innerd,gold,goldd=[hexc(p[k]) for k in('main','hem','trim','trim2','inner','inner2','gold','gold2')]
    def rect(x0,x1,y0,y1,col):c.set_source_rgb(*col);c.rectangle(x0*S,y0*S,(x1-x0)*S,(y1-y0)*S);c.fill()
    def vgrad(x0,x1,y0,y1,stops):
        q=cairo.LinearGradient(0,y0*S,0,y1*S);[q.add_color_stop_rgb(t,*k) for t,k in stops];c.set_source(q);c.rectangle(x0*S,y0*S,(x1-x0)*S,(y1-y0)*S);c.fill()
    def goldstroke(w,shine=.85,col=None):
        c.set_line_width(w+2.2);c.set_source_rgb(*mix(goldd,(0,0,0),.25));c.stroke_preserve();g.set_line_width(w);pth=c.copy_path();g.append_path(pth);g.set_source_rgba(0,0,0,shine);g.stroke()
        c.set_line_width(w);c.set_source_rgb(*(col or gold));c.stroke()
    def cloud(x,y,r,fl=1,w=3.2,col=None,sh=.8):
        """mây như ý: ba cuộn xoắn"""
        for dx,dy,rr,d in((0,0,1,1),(1.35,.30,.72,-1),(-1.25,.35,.66,1)):
            cx,cy,R=x+fl*dx*r,y+dy*r,rr*r
            for i in range(46):
                t=i/45;a=math.pi*(.95+2.35*t);q=R*(1-t*.86);px,py=cx+fl*d*math.cos(a)*q,cy+math.sin(a)*q
                (c.move_to if i==0 else c.line_to)(px,py)
            goldstroke(w,sh,col)
        c.move_to(x-fl*2.0*r,y+.95*r);c.curve_to(x-fl*.8*r,y+1.35*r,x+fl*.9*r,y+.7*r,x+fl*2.6*r,y+1.1*r);goldstroke(w,sh,col)
        c.move_to(x-fl*1.2*r,y+1.35*r);c.curve_to(x,y+1.7*r,x+fl*1.0*r,y+1.15*r,x+fl*1.9*r,y+1.5*r);goldstroke(w*.8,sh,col)
    def meander(x0,x1,y,h,w=3):
        n=round((x1-x0)/(h*1.5));s=(x1-x0)/n
        for i in range(n):
            x=x0+i*s
            for k,(a,b) in enumerate(((0,1),(0,0),(.82,0),(.82,.78),(.30,.78),(.30,.36),(.56,.36))):(c.move_to if k==0 else c.line_to)(x+a*s,y+b*h)
            c.move_to(x,y+h);c.line_to(x+s,y+h);goldstroke(w)
    def hline(x0,x1,y,w):c.move_to(x0,y);c.line_to(x1,y);goldstroke(w)
    c.set_line_join(cairo.LINE_JOIN_ROUND);c.set_line_cap(cairo.LINE_CAP_ROUND);g.set_line_join(cairo.LINE_JOIN_ROUND);g.set_line_cap(cairo.LINE_CAP_ROUND)
    rect(0,1,0,1,main)
    # thân áo
    vgrad(0,.5,0,.335,((0,main),(.7,main),(1,mix(main,main2,.18))))
    for sx in(-1,1):cloud(.25*S+sx*.062*S,.150*S,26,sx,3.4)
    cloud(.02*S,.12*S,40,1,3.6);cloud(.48*S,.12*S,40,-1,3.6)
    # tay áo: v .02 vai -> .32 cổ tay
    vgrad(.5,1,0,.335,((0,main),(.45,main),(1,main2)))
    rect(.5,1,.283,.335,trim);rect(.5,1,.283,.2850,goldd);meander(.5*S,S,.291*S,.018*S,3);hline(.5*S,S,.2835*S,3.5);hline(.5*S,S,.3165*S,4)
    for i in range(4):cloud((.56+i*.125)*S,.245*S,24,1 if i%2 else -1,3)
    # tà áo ngoài
    y0,y1=.340,.690
    vgrad(0,1,y0,y1,((0,main),(.45,mix(main,main2,.12)),(.85,main2),(1,main2)))
    rng=np.random.default_rng(4)
    for i in range(70): # nếp vải mờ
        x=(i+rng.random())/70*S;c.move_to(x,y0*S);c.curve_to(x+8,(y0+.12)*S,x-10,(y0+.22)*S,x+rng.normal(0,14),y1*S);c.set_line_width(5+rng.random()*13);c.set_source_rgba(*((0,0,0,.035) if i%2 else (1,1,1,.045)));c.stroke()
    b0=.640;rect(0,1,b0,y1,trim);meander(0,S,(b0+.010)*S,.021*S,3.2);hline(0,S,b0*S,4);hline(0,S,(y1-.008)*S,5)
    for i in range(9):cloud((i+.5)/9*S,(.600 if i%2 else .575)*S,34 if i%2 else 25,1 if i%2 else -1,3.4)
    for sx in(0,1): # viền tà mở trước
        x=sx*S;a,b=(0,.020*S) if sx==0 else (S-.020*S,S);c.rectangle(a,y0*S,b-a,(y1-y0)*S);c.set_source_rgb(*trim);c.fill();e=b if sx==0 else a;c.move_to(e,y0*S);c.line_to(e,b0*S);goldstroke(4)
    # váy trong
    vgrad(0,1,.695,.866,((0,inner),(.6,inner),(1,innerd)));hline(0,S,.853*S,3)
    for i in range(16):cloud((i+.5)/16*S,.832*S,13,1 if i%2 else -1,2.2)
    # dải cổ / đai
    rect(0,1,.868,.942,trim);hline(0,S,.8765*S,5);hline(0,S,.9330*S,5);meander(0,S,.8885*S,.032*S,3.4)
    # dải nhỏ + mẫu màu
    rect(0,.2,.942,1,hexc(p.get('under','#f4f1ea')));hline(0,.2*S,.9815*S,2.5)
    for x,col,sh in((.25,mix(main2,(0,0,0),.35),0),(.40,hexc(p['pants']),0),(.47,hexc(p['ribbon']),.1),(.53,gold,1),(.60,hexc(p['jade']),.9),(.68,hexc(p['boot']),.15)):
        rect(x-.03,x+.03,.942,1,col);g.set_source_rgba(0,0,0,sh);g.rectangle((x-.03)*S,.942*S,.06*S,.058*S);g.fill()
    vgrad(.712,.79,.942,1,((0,mix(hexc(p['boot']),(1,1,1),.10)),(1,hexc(p['boot']))));rect(.72,.78,.995,1,(.92,.9,.86));rect(.79,1,.942,1,mix(main2,(0,0,0),.35)) if 0 else None
    rect(.735,.765,.955,.975,mix(main2,(0,0,0),.3)) if 0 else None
    a=np.ndarray((S,S,4),np.uint8,sf.get_data()).copy();st=gl.get_stride();al=np.ndarray((S,st),np.uint8,gl.get_data())[:,:S].copy()
    # sớ vải
    n=np.random.default_rng(1).normal(0,1,(S,S)).astype(np.float32);w=cv2.GaussianBlur(n,(1,9),0)*2.2+cv2.GaussianBlur(n,(9,1),0)*2.2;lo=cv2.resize(cv2.GaussianBlur(n[:256,:256],(0,0),3),(S,S))*22
    m=1-al.astype(np.float32)/255;f=1+(w+lo)*.012*m
    a=np.clip(a[:,:,:3].astype(np.float32)*f[...,None],0,255).astype(np.uint8);im=np.dstack([a,np.maximum(al,1)])
    if size!=S:im=cv2.resize(im,(size,size),interpolation=cv2.INTER_AREA)
    from PIL import Image
    Image.fromarray(cv2.cvtColor(im,cv2.COLOR_BGRA2RGBA)).save(os.path.join(out,f'cloth_{name}.webp'),quality=86,method=5,exact=True)
PAL=dict(
 vai=dict(main='#6d7380',hem='#4b5160',trim='#2c303b',trim2='#222222',inner='#b9b4a8',inner2='#8d897f',gold='#a59a80',gold2='#6d6450',pants='#3a3d47',ribbon='#4b5160',jade='#8fae9f',boot='#33302e'),
 thanh=dict(main='#eef1f0',hem='#7fa9bd',trim='#1f4358',trim2='#16303f',inner='#dfe8ea',inner2='#a9c6d2',gold='#e3bd68',gold2='#94692a',pants='#e2e6e6',ribbon='#2c6a80',jade='#56c79a',boot='#2a3038'),
 han=dict(main='#e4eefb',hem='#5b82c4',trim='#1d3566',trim2='#122347',inner='#f7faff',inner2='#b9cdf0',gold='#dfe8f4',gold2='#7f96bd',pants='#dfe8f6',ribbon='#8fb4ee',jade='#a6e6ff',boot='#22345a',under='#ffffff'),
 viem=dict(main='#7c1d17',hem='#2a0b0a',trim='#1a0808',trim2='#0a0303',inner='#e8a14a',inner2='#a5521c',gold='#f0b24c',gold2='#8a4a14',pants='#2b1412',ribbon='#f0b24c',jade='#ff8a3c',boot='#170a09',under='#f0e2cf'),
 huyen=dict(main='#262a35',hem='#11131a',trim='#0d0f15',trim2='#000000',inner='#7d2a2a',inner2='#4c1418',gold='#d9ae58',gold2='#7d5520',pants='#1d2028',ribbon='#a8322f',jade='#4fd0b0',boot='#15161c',under='#e8e2d8'),
 ngoc=dict(main='#dff0e6',hem='#3f9078',trim='#14493d',trim2='#0d332b',inner='#f3f5ec',inner2='#b5d9c5',gold='#e9ca7c',gold2='#8f7030',pants='#e6eee8',ribbon='#e9ca7c',jade='#7be0c0',boot='#1d3530'),
 ngoaimon=dict(main='#8fb0b8',hem='#54808e',trim='#e9ecea',trim2='#cccccc',inner='#eef0ee',inner2='#c4d2d4',gold='#5b7f8c',gold2='#3a5662',pants='#dfe3e2',ribbon='#e9ecea',jade='#8fd0b8',boot='#363b42'),
 truonglao=dict(main='#f2efe6',hem='#c3b48e',trim='#5a1f24',trim2='#3f1217',inner='#e3dac3',inner2='#b9a57a',gold='#dcb35c',gold2='#8a6226',pants='#d9d0bb',ribbon='#7a2a2e',jade='#5fc39a',boot='#3a2a24'),
 quansu=dict(main='#3b3a5c',hem='#24233d',trim='#c8a45a',trim2='#a27c37',inner='#d9d4e4',inner2='#a49cc0',gold='#2a294a',gold2='#17162e',pants='#2a2942',ribbon='#c8a45a',jade='#9ad7e8',boot='#1c1b2b'),
 dan=dict(main='#f0dfe0',hem='#c47a86',trim='#7c2f45',trim2='#5a1d30',inner='#fbf4f1',inner2='#ecc9cc',gold='#e8c583',gold2='#9a7038',pants='#f3e6e4',ribbon='#c4566f',jade='#7fd6b0',boot='#5a2a38'),
 ren=dict(main='#5b4030',hem='#3a271c',trim='#23262c',trim2='#15171b',inner='#a8937a',inner2='#7c6850',gold='#b98a4a',gold2='#6f4d22',pants='#33302e',ribbon='#8c3a28',jade='#c98b4a',boot='#231c18',under='#cfc4b0'),
 ma=dict(main='#1b1518',hem='#4a0d12',trim='#5b0f16',trim2='#33070b',inner='#3a0a0e',inner2='#160406',gold='#b0473a',gold2='#4d120f',pants='#141113',ribbon='#8c1218',jade='#ff4a3a',boot='#0e0c0d',under='#3a3234'))
if __name__=='__main__':
    out=sys.argv[1];only=sys.argv[2:] or PAL
    for k in only:paint(k,PAL[k],out,2048 if k in('vai','thanh','huyen','ngoc','ma','han','viem') else 1024);print(k)
