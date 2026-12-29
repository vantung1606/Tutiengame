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
    mot=p.get('mot','may');_cloud=cloud
    def curve(pts,w,col=None,sh=.8,close=False,fill=None):
        for i,(a,b) in enumerate(pts):(c.move_to if i==0 else c.line_to)(a,b)
        if close:c.close_path()
        if fill:c.set_source_rgb(*fill);c.fill_preserve()
        goldstroke(w,sh,col)
    def petals(x,y,r,n,a0,wd,w,col=None,sh=.8,fill=None,l0=.12):
        for k in range(n):
            a=a0+2*math.pi*k/n;q=[]
            for i in range(21):
                t=i/20;e=math.sin(math.pi*t**.8)*wd;q.append((x+math.cos(a)*r*(l0+(1-l0)*t)-math.sin(a)*r*e,y+math.sin(a)*r*(l0+(1-l0)*t)+math.cos(a)*r*e))
            for i in range(20,-1,-1):
                t=i/20;e=-math.sin(math.pi*t**.8)*wd;q.append((x+math.cos(a)*r*(l0+(1-l0)*t)-math.sin(a)*r*e,y+math.sin(a)*r*(l0+(1-l0)*t)+math.cos(a)*r*e))
            curve(q,w,col,sh,True,fill)
    acc=hexc(p['acc']) if 'acc' in p else None;big=S*.018
    def cloud(x,y,r,fl=1,w=3.2,col=None,sh=.8):
        """họa tiết đổi theo từng bộ áo"""
        R=r*1.55
        if mot=='may':return _cloud(x,y,r,fl,w,col,sh)
        if mot=='hoa':
            petals(x,y,R,5,.3*fl,.34,w*.8,col,sh,acc);petals(x+R*1.5*fl,y+R*.8,R*.45,5,0,.34,w*.6,col,sh,acc)
            for k in range(3):curve([(x+R*(1.2+k*.5)*fl,y-R*(.7+.35*k)),(x+R*(1.35+k*.5)*fl,y-R*(.55+.35*k))],w*1.6,acc or col,sh)
        elif mot=='truc':
            for k in(-1,0,1):
                xx=x+k*R*.8;curve([(xx,y+R*2.2),(xx+R*.12*k,y-R*2)],w*1.5,acc or col,sh)
                for q in range(3):
                    yy=y+R*(1.2-q*1.3);curve([(xx-R*.13,yy),(xx+R*.16,yy)],w,col,sh)
                    for d in(-1,1):c.move_to(xx,yy);c.curve_to(xx+d*R*.5,yy-R*.5,xx+d*R*.9,yy-R*.3,xx+d*R*1.25,yy+R*.25);c.curve_to(xx+d*R*.8,yy-.05*R,xx+d*R*.4,yy-R*.1,xx,yy);c.set_source_rgb(*(acc or gold));c.fill()
        elif mot=='song':
            for q in range(3):
                for k in range(-2,3):
                    cx=x+k*R*1.15+(q%2)*R*.57;cy=y+q*R*.62
                    for m in(1,.68,.36):curve([(cx+math.cos(a)*R*.6*m,cy-math.sin(a)*R*.6*m) for a in np.linspace(0,math.pi,14)],w*.7,acc if m==.68 else col,sh)
        elif mot=='vay':
            for q in range(5):
                for k in range(-3,4):
                    cx=x+k*R*.72+(q%2)*R*.36;cy=y-R+q*R*.46;pts=[(cx+math.cos(a)*R*.38,cy+math.sin(a)*R*.5) for a in np.linspace(0,math.pi,12)];curve(pts,w*.8,col,sh,False,acc)
        elif mot=='hac':
            for k in range(9):
                a=math.pi*(1.05+.9*k/8);l=R*(1.3+.7*math.sin(k/8*math.pi));curve([(x,y),(x+math.cos(a)*l*.6*1.1,y+math.sin(a)*l*.5),(x+math.cos(a)*l,y+math.sin(a)*l*.7)],w*1.9 if k%2 else w,acc if k%2 else col,sh)
            curve([(x,y),(x+fl*R*.4,y+R*.5),(x+fl*R*.2,y+R*1.0),(x+fl*R*.55,y+R*1.35)],w*1.7,col,sh);c.arc(x+fl*R*.6,y+R*1.38,w*1.6,0,7);c.set_source_rgb(.8,.15,.12);c.fill()
        elif mot=='lua':
            for k in range(-2,3):
                h=R*(2.4-abs(k)*.55);cx=x+k*R*.62
                for m,cl in((1,col),(.55,acc)):
                    c.move_to(cx-R*.34*m,y+R);c.curve_to(cx-R*.6*m,y+R-h*.45*m,cx+R*.18*m,y+R-h*.5*m,cx-R*.05*m+fl*R*.1,y+R-h*m);c.curve_to(cx+R*.35*m,y+R-h*.6*m,cx+R*.62*m,y+R-h*.35*m,cx+R*.34*m,y+R)
                    if cl and m<1:c.set_source_rgb(*cl);c.fill_preserve()
                    goldstroke(w*.9,sh,col)
        elif mot=='set':
            for k,m in((-1,.7),(0,1),(1,.7)):
                cx=x+k*R*1.1;h=R*2.2*m;q=[(cx+R*.3*m,y-h),(cx-R*.4*m,y+h*.1),(cx,y+h*.05),(cx-R*.25*m,y+h),(cx+R*.45*m,y-h*.18),(cx+R*.05*m,y-h*.12)];curve(q,w*.8,col,sh,True,acc)
        elif mot=='sao':
            rg=np.random.default_rng(int(x*7+y));pp=[(x+rg.normal(0,R*1.3),y+rg.normal(0,R*.8)) for _ in range(6)];pp.sort();curve(pp,w*.45,col,sh*.7)
            for i,(a,b) in enumerate(pp):petals(a,b,R*(.55 if i%3==0 else .32),4,math.pi/4*(i%2),.13,w*.4,acc or col,1,acc or gold,0)
        elif mot=='cot':
            for k in range(-2,3):
                cx=x+k*R*.55;curve([(cx,y-R*(1.5-abs(k)*.3)),(cx,y+R*(1.5-abs(k)*.3))],w*2.1,acc or col,.1)
                for d in(-1,1):
                    for q in(-1,1):c.arc(cx+d*w*1.1,y+q*R*(1.5-abs(k)*.3),w*1.5,0,7);c.set_source_rgb(*(acc or gold));c.fill()
        elif mot=='phuong':
            for k in range(7):
                a=-math.pi/2+(k-3)*.36;l=R*(2.3-abs(k-3)*.22);ex,ey=x+math.cos(a)*l,y+math.sin(a)*l+R*.8;c.move_to(x,y+R*.8);c.curve_to(x+math.cos(a-.4)*l*.5,y+R*.8+math.sin(a-.4)*l*.5,ex-math.cos(a+.5)*l*.2,ey,ex,ey);goldstroke(w,sh,col);c.save();c.translate(ex,ey);c.rotate(a);c.scale(1.5,1);c.arc(0,0,R*.22,0,7);c.restore();c.set_source_rgb(*(acc or gold));c.fill_preserve();goldstroke(w*.6,sh,col)
        elif mot=='rong':
            pts=[(x+fl*(t*R*4.2-R*2.1),y+math.sin(t*9)*R*.62) for t in np.linspace(0,1,50)]
            for i in range(49):
                t=i/49;c.move_to(*pts[i]);c.line_to(*pts[i+1]);c.set_line_width(w*(4.6*math.sin(math.pi*(t*.86+.1))+.8));c.set_source_rgb(*(acc or gold));c.stroke()
            curve(pts,w*.9,col,sh)
            for i in range(3,47,4):a,b=pts[i];curve([(a,b-w*2),(a-fl*w*1.5,b-w*5)],w*.8,col,sh)
            hx,hy=pts[-1];c.arc(hx,hy,R*.3,0,7);c.set_source_rgb(*(acc or gold));c.fill_preserve();goldstroke(w,sh,col);curve([(hx,hy-R*.25),(hx-fl*R*.5,hy-R*.8)],w,col,sh);curve([(hx+fl*R*.1,hy-R*.25),(hx-fl*R*.2,hy-R*.85)],w,col,sh)
        elif mot=='muc':
            rg=np.random.default_rng(int(x+y*3))
            for k in range(16):
                a,b=x+rg.normal(0,R*1.5),y+rg.normal(0,R*1.2);q=abs(rg.normal(0,R*.7))+2;gg=cairo.RadialGradient(a,b,0,a,b,q);cc=acc or trim;gg.add_color_stop_rgba(0,*cc,.5);gg.add_color_stop_rgba(.7,*cc,.28);gg.add_color_stop_rgba(1,*cc,0);c.set_source(gg);c.arc(a,b,q,0,7);c.fill()
        elif mot=='tron':
            pass
    vien=p.get('vien','hoi')
    def meander(x0,x1,y,h,w=3):
        if vien=='song':
            n=round((x1-x0)/(h*1.6));s=(x1-x0)/n
            for i in range(n):
                for m in(1,.55):curve([(x0+(i+.5)*s+math.cos(a)*s*.48*m,y+h*.95-math.sin(a)*h*.9*m) for a in np.linspace(0,math.pi,12)],w)
            return
        if vien=='tram':
            n=round((x1-x0)/(h*1.1));s=(x1-x0)/n
            for i in range(n):
                cx=x0+(i+.5)*s;q=[(cx,y),(cx+s*.38,y+h/2),(cx,y+h),(cx-s*.38,y+h/2)];curve(q,w,None,.85,True,acc if i%2 else None)
            return
        if vien=='day':
            for q in(0,math.pi):curve([(a,y+h/2+math.sin(a/h*1.6+q)*h*.42) for a in np.linspace(x0,x1,int((x1-x0)/6))],w)
            return
        if vien=='khong':
            hline(x0,x1,y+h*.5,w*1.6);return
        _me(x0,x1,y,h,w)
    def _me(x0,x1,y,h,w=3):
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
 ma=dict(main='#1b1518',hem='#4a0d12',trim='#5b0f16',trim2='#33070b',inner='#3a0a0e',inner2='#160406',gold='#b0473a',gold2='#4d120f',pants='#141113',ribbon='#8c1218',jade='#ff4a3a',boot='#0e0c0d',under='#3a3234'),
 truc=dict(main='#cfe2c4',hem='#6fa06a',trim='#2a4a30',trim2='#1c3322',inner='#f1f4e6',inner2='#bcd3ae',gold='#d8d29a',gold2='#6f7a3a',pants='#dfe6d2',ribbon='#4f8a56',jade='#8fe08a',boot='#2f3a2c',mot='truc',vien='day',acc='#3f7a48'),
 dao=dict(main='#fbe6ea',hem='#e79ab0',trim='#b8486a',trim2='#8a2f4c',inner='#fffaf8',inner2='#f6cdd6',gold='#f0d0a0',gold2='#a8703c',pants='#fbeeee',ribbon='#e06a8c',jade='#ffc0d0',boot='#7a3448',mot='hoa',vien='day',acc='#f07a98'),
 mac=dict(main='#e9e9e6',hem='#5a5e66',trim='#22252c',trim2='#14161a',inner='#f6f6f4',inner2='#a8abb0',gold='#8a8f98',gold2='#3a3d44',pants='#d8d8d6',ribbon='#2c3038',jade='#c8d0d8',boot='#1c1e22',mot='muc',vien='khong',acc='#1c2028'),
 song=dict(main='#2f6a9a',hem='#123a66',trim='#e6eef4',trim2='#c4d4e0',inner='#d8ecf6',inner2='#8fbcd8',gold='#f0f6fa',gold2='#4a7fa8',pants='#1c3f66',ribbon='#e6eef4',jade='#7fe8ff',boot='#0e2440',mot='song',vien='song',acc='#8fd0ee'),
 kim=dict(main='#b88a3c',hem='#6a4418',trim='#3a1410',trim2='#240a08',inner='#e8d8a8',inner2='#b89a58',gold='#ffe08a',gold2='#7a4e14',pants='#4a2c18',ribbon='#a8281c',jade='#ff7a4a',boot='#2a1810',mot='vay',vien='tram',acc='#d8a848'),
 hac=dict(main='#f7f9fb',hem='#a8c0d6',trim='#33465e',trim2='#223044',inner='#ffffff',inner2='#d2dfea',gold='#aebfd0',gold2='#5f7690',pants='#eef2f6',ribbon='#c8382c',jade='#e84a3a',boot='#2a3442',mot='hac',vien='day',acc='#5f7894'),
 tu=dict(main='#6a3fa0',hem='#2f1a5a',trim='#1c1238',trim2='#120a26',inner='#e4d6f6',inner2='#a88ad0',gold='#e6c8ff',gold2='#7a4fb0',pants='#3a2468',ribbon='#d8b0ff',jade='#ff9af0',boot='#1c1230',mot='may',vien='hoi'),
 bachcot=dict(main='#3a3634',hem='#1c1a1a',trim='#d8d0bc',trim2='#a89f88',inner='#6a625a',inner2='#3f3934',gold='#8a8070',gold2='#4a4438',pants='#24211f',ribbon='#8a1c1c',jade='#7fff9a',boot='#141212',mot='cot',vien='tram',acc='#e8e0cc'),
 loi=dict(main='#2a3568',hem='#141a3c',trim='#0c1028',trim2='#070a1a',inner='#c8d0ff',inner2='#7a86d8',gold='#b0bcff',gold2='#3f4ca8',pants='#1a2148',ribbon='#ffe060',jade='#a0b8ff',boot='#0c0f20',mot='set',vien='tram',acc='#ffe978'),
 sao=dict(main='#1c2350',hem='#0a0d28',trim='#c8b070',trim2='#9a8248',inner='#3a4a9a',inner2='#1c2660',gold='#ffeeb0',gold2='#8a7030',pants='#141a3c',ribbon='#e0d0a0',jade='#fff4c0',boot='#0a0c1c',mot='sao',vien='khong',acc='#fff6d0'),
 phuong=dict(main='#d8401c',hem='#8a0f1c',trim='#5a0a18',trim2='#3a0610',inner='#ffd890',inner2='#f08a3c',gold='#ffd060',gold2='#9a4a10',pants='#7a1420',ribbon='#ffb040',jade='#3fd8c8',boot='#3a0a10',mot='phuong',vien='lua' if 0 else 'day',acc='#2fb8b0'),
 long=dict(main='#1f6a5a',hem='#0c3a3a',trim='#d8b050',trim2='#a07a28',inner='#d8f0e0',inner2='#7ab8a0',gold='#ffe08a',gold2='#7a5a14',pants='#144840',ribbon='#ffd060',jade='#ffcf50',boot='#0c2824',mot='rong',vien='hoi',acc='#4fc89a'),
 dem=dict(main='#1c1e26',hem='#121318',trim='#2c303c',trim2='#1c1f28',inner='#2a2d38',inner2='#1a1c24',gold='#5a6070',gold2='#2c303a',pants='#15161c',ribbon='#7a1c24',jade='#c83a3a',boot='#0c0c10',under='#24262e',mot='tron',vien='khong'),
 hong=dict(main='#c81c24',hem='#8a0c18',trim='#2a0c10',trim2='#1a0608',inner='#f0c050',inner2='#c8862c',gold='#ffd870',gold2='#9a5a18',pants='#8a1018',ribbon='#ffd060',jade='#ffe8a0',boot='#4a0a10',mot='hoa',vien='hoi',acc='#ffcf60'),
 tien=dict(main='#ffffff',hem='#cfe4ff',trim='#f0d890',trim2='#d0b060',inner='#f4faff',inner2='#d0e0ff',gold='#ffe9a8',gold2='#c8a048',pants='#ffffff',ribbon='#ffe0a0',jade='#b0f0ff',boot='#e0d0a8',under='#ffffff',mot='phuong',vien='song',acc='#a8dcff'),
 hovuong=dict(main='#1a1c26',hem='#0c0e16',trim='#3a6a9a',trim2='#24486c',inner='#c8d8e6',inner2='#7a94ac',gold='#8fdcff',gold2='#2a5a80',pants='#14161e',ribbon='#8fdcff',jade='#a8ecff',boot='#0a0b10',mot='cot',vien='tram',acc='#6fc0f0'),
 vanyeu=dict(main='#2c5a50',hem='#14322e',trim='#c89a4a',trim2='#8a6424',inner='#f0e4c0',inner2='#c0a878',gold='#ffd890',gold2='#7a5a24',pants='#1c3c38',ribbon='#e86a3a',jade='#ff9a5a',boot='#1a2a24',mot='vay',vien='lua' if 0 else 'day',acc='#e8b060'),
 hukhong=dict(main='#3a3f7a',hem='#14163a',trim='#d8dcf8',trim2='#a8b0e0',inner='#f4f4ff',inner2='#b0b4e8',gold='#e8e0ff',gold2='#6a60b0',pants='#20244e',ribbon='#b8a8ff',jade='#d0c8ff',boot='#0e1028',mot='sao',vien='song',acc='#c8c0ff'),
 maton=dict(main='#2a0a10',hem='#8a0c14',trim='#c81c1c',trim2='#8a0f10',inner='#1a0608',inner2='#0a0304',gold='#ff5a30',gold2='#7a140c',pants='#16060a',ribbon='#e02020',jade='#ff3030',boot='#100406',under='#2a1a1c',mot='lua',vien='tram',acc='#ff8a30'))
if __name__=='__main__':
    out=sys.argv[1];only=sys.argv[2:] or PAL
    for k in only:paint(k,PAL[k],out,2048 if k in('vai','thanh','huyen','ngoc','ma','han','viem') else 1280 if 'mot' in PAL[k] else 1024);print(k)
