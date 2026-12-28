"""Texture môi trường: nền đất (ambientCG CC0) + ngói, gỗ, lá, hiệu ứng tự vẽ. python3 paint_world.py <tex ambientcg> <out>"""
import sys,math,os,numpy as np,cairocffi as cairo,cv2
from PIL import Image
SRC,OUT=sys.argv[1],sys.argv[2];rng=np.random.default_rng(5)
rd=lambda n,k='Color':np.asarray(Image.open(f'{SRC}/{n}/{n}_1K-JPG_{k}.jpg').convert('RGB')).astype(np.float32)/255
def surf(w,h=None):s=cairo.ImageSurface(cairo.FORMAT_ARGB32,w,h or w);return s,cairo.Context(s)
def arr(s):
    s.flush();a=np.ndarray((s.get_height(),s.get_width(),4),np.uint8,s.get_data()).astype(np.float32)/255;al=a[...,3:];return np.dstack([a[...,2::-1]/np.maximum(al,1e-4)*(al>0),al])
def tnoise(n,f,seed=0,octv=4):
    r=np.random.default_rng(seed);o=np.zeros((n,n),np.float32);amp=1;tot=0
    for k in range(octv):
        g=r.random((f,f)).astype(np.float32);g=np.pad(g,2,mode='wrap');sc=n//f;b=cv2.resize(g,None,fx=sc,fy=sc,interpolation=cv2.INTER_CUBIC)[2*sc:2*sc+n,2*sc:2*sc+n];o+=b*amp;tot+=amp;amp*=.5;f*=2
        if f>n//2:break
    o/=tot;return (o-o.min())/(o.max()-o.min())
def save(n,a,q=88):Image.fromarray((np.clip(a,0,1)*255).astype(np.uint8)).save(f'{OUT}/{n}',quality=q,method=5,exact=True)
def nrm(h,s):
    dx=(np.roll(h,-1,1)-np.roll(h,1,1))*s;dy=(np.roll(h,-1,0)-np.roll(h,1,0))*s;n=np.dstack([-dx,dy,np.ones_like(h)]);return n/np.linalg.norm(n,axis=2,keepdims=True)*.5+.5
grade=lambda a,mul,sat=1,g=1:np.clip(((a.mean(2,keepdims=True)+(a-a.mean(2,keepdims=True))*sat)**g)*np.array(mul),0,1)
N=1024
# 1 cỏ
g=rd('Grass004');m=rd('Ground037');mo=tnoise(N,4,1)[...,None];grass=grade(g,(.78,1.12,.80),.85,.95)*(1-.35*mo)+grade(m,(.62,.86,.55),.8)*.35*mo
# 2 đất
d=rd('Ground054');dirt=grade(d,(.92,.86,.78),.9,1.15)*(.80+.4*tnoise(N,8,2)[...,None]);mm=np.clip(tnoise(N,8,3)*2.6-1.5,0,1)[...,None];dirt=dirt*(1-mm*.6)+grade(m,(.7,.8,.6),.6)*mm*.6
# 3 đá vách
r=rd('Rock051');rock=grade(r,(.93,.98,1.02),.45,.95)
# 4 sân đá: phiến lớn so le + rêu khe
s,c=surf(N);c.set_source_rgb(.30,.33,.29);c.paint();rows=4;H=N//rows;hgt=np.zeros((N,N),np.float32)
hs,hc=surf(N)
for j in range(rows):
    x=(j%2)*(-128);cols=4
    for i in range(cols+1):
        w=N//cols;v=.60+rng.random()*.13;w2=w
        for cc,val in((c,(v*.98,v,v*.96)),(hc,(.75+.25*rng.random(),)*3)):
            for ox in(0,):
                px,py=x+i*w+5,j*H+5;W,Hh=w2-10,H-10;rad=9;cc.new_sub_path();cc.arc(px+W-rad,py+rad,rad,-math.pi/2,0);cc.arc(px+W-rad,py+Hh-rad,rad,0,math.pi/2);cc.arc(px+rad,py+Hh-rad,rad,math.pi/2,math.pi);cc.arc(px+rad,py+rad,rad,math.pi,1.5*math.pi);cc.close_path()
                if (i==0 or i==cols) and j%2: rngv=.66;val=(rngv,)*3 if cc is c else (.9,)*3
                cc.set_source_rgb(*val);cc.fill()
pv=arr(s)[...,:3];ph=cv2.GaussianBlur(arr(hs)[...,0],(0,0),2.5);det=rd('Rock030').mean(2);det=det/det.mean();pv*=(.72+.28*det)[...,None];pv*=(.88+.22*tnoise(N,4,9))[...,None];mo=np.clip((1-ph)*1.2-.15+ (tnoise(N,8,7)-.62)*1.3,0,1)[...,None]*.6;pave=pv*(1-mo)+np.array([.36,.44,.27])*mo*(.7+.6*tnoise(N,64,8)[...,None])
col=np.concatenate([grass,dirt,rock,pave],0);save('ground.webp',col,86)
def nm(n):return cv2.resize(rd(n,'NormalGL'),(512,512),interpolation=cv2.INTER_AREA)
nrmA=np.concatenate([nm('Grass004'),nm('Ground037'),nm('Rock051'),cv2.resize(nrm(ph*.8+det*.10,5),(512,512))],0);save('ground_n.webp',nrmA,90)
# ngói ống lưu ly (lặp): u ngang, v dọc mái
n=512;xx,yy=np.meshgrid(np.arange(n)/n,np.arange(n)/n);k=8;fx=(xx*k)%1;bar=np.sqrt(np.clip(1-((fx-.5)/.30)**2,0,1));pan=np.where(abs(fx-.5)>.30,.25*np.cos((fx)*2*np.pi)**2,0);row=(yy*6)%1;h=np.maximum(bar,pan*.5)+.16*(1-row);shade=.42+.58*np.clip(h,0,1);shade*=1-.35*np.exp(-((row-.03)/.05)**2);cl=np.array([.23,.40,.45])*(1+.18*(np.random.default_rng(3).random((6,8))[(yy*6).astype(int)%6,(xx*8).astype(int)%8]-.5))[...,None];save('roof.webp',np.clip(cl*shade[...,None]*1.55,0,1));save('roof_n.webp',nrm(cv2.GaussianBlur(h.astype(np.float32),(0,0),1.2),4),90)
# đá xây (lặp)
q=grade(rd('Rock030'),(1.95,2.0,1.95),.35,.85);q=q*.72+.10;save('stone.webp',cv2.resize(q,(512,512),interpolation=cv2.INTER_AREA))
# ── gỗ/kiến trúc atlas 1024 (không lặp) : ô 256
A=1024;s,c=surf(A)
def box(x,y,w,h,col):c.set_source_rgb(*col);c.rectangle(x,y,w,h);c.fill()
RED,DRED,GOLD,TEAL,BLUE,WOOD=(.55,.13,.10),(.34,.07,.06),(.88,.68,.32),(.10,.38,.38),(.12,.24,.44),(.33,.20,.13)
box(0,0,256,256,RED);box(256,0,256,256,WOOD);box(512,0,256,256,(.90,.87,.79));box(768,0,256,256,GOLD)
# cửa sổ hoa văn 0,256
def lattice(x,y,w,h,bg,fr):
    box(x,y,w,h,fr);box(x+14,y+14,w-28,h-28,bg);c.set_source_rgb(*fr);c.set_line_width(6);st=(w-28)/4
    for i in range(-4,9):
        c.save();c.rectangle(x+14,y+14,w-28,h-28);c.clip();c.move_to(x+14+i*st,y+14);c.line_to(x+14+i*st+(h-28),y+h-14);c.stroke();c.move_to(x+14+i*st,y+h-14);c.line_to(x+14+i*st+(h-28),y+14);c.stroke();c.restore()
    c.arc(x+w/2,y+h/2,w*.17,0,7);c.set_source_rgb(*bg);c.fill_preserve();c.set_source_rgb(*fr);c.set_line_width(8);c.stroke()
lattice(0,256,256,256,(.95,.83,.58),DRED)
# cửa bàn khoa 256,256 (256x512)
box(256,256,256,512,DRED)
for i in range(2):
    x=256+i*128;lattice(x+8,268,112,300,(.93,.80,.55),RED);box(x+14,586,100,160,RED);c.set_source_rgb(*GOLD);c.set_line_width(4);c.rectangle(x+22,596,84,140);c.stroke();c.arc(x+64,666,28,0,7);c.stroke()
    for a in range(4):c.arc(x+64+17*math.cos(a*math.pi/2),666+17*math.sin(a*math.pi/2),9,0,7);c.stroke()
# xà vẽ hoa văn 512,256 (512x128)
box(512,256,512,128,BLUE);box(512,256,512,14,GOLD);box(512,370,512,14,GOLD)
for i in range(5):
    x=512+i*102.4+51;c.move_to(x-50,320);c.line_to(x,276);c.line_to(x+50,320);c.line_to(x,364);c.close_path();c.set_source_rgb(*(TEAL if i%2 else RED));c.fill_preserve();c.set_source_rgb(*GOLD);c.set_line_width(5);c.stroke()
    for a in range(6):c.arc(x+15*math.cos(a*math.pi/3),320+15*math.sin(a*math.pi/3),8,0,7);c.set_source_rgb(.95,.9,.8);c.fill()
    c.arc(x,320,8,0,7);c.set_source_rgb(*GOLD);c.fill()
# đấu củng 512,384 ; ván 768,384
box(512,384,256,128,TEAL);c.set_source_rgb(*GOLD);c.set_line_width(6);c.rectangle(520,392,240,112);c.stroke();box(768,384,256,128,DRED)
# biển hiệu 512,512 (512x256)
box(512,512,512,256,(.07,.10,.13));c.set_source_rgb(*GOLD);c.set_line_width(16);c.rectangle(524,524,488,232);c.stroke();c.set_line_width(4);c.rectangle(544,544,448,192);c.stroke()
def text(t,cx,cy,sz,col,font):
    c.select_font_face(font,cairo.FONT_SLANT_NORMAL,cairo.FONT_WEIGHT_BOLD);c.set_font_size(sz);e=c.text_extents(t);c.move_to(cx-e[2]/2-e[0],cy-e[3]/2-e[1]);c.set_source_rgb(*col);c.show_text(t)
CJK=os.environ.get('CJK','Noto Serif CJK SC');text('青雲宗',768,626,118,(.95,.78,.40),CJK);text('THANH VÂN TÔNG',768,712,30,(.95,.78,.40),'DejaVu Serif')
# cờ 0,768 (128x256) x2; bảng 256,768
for i,cc in enumerate(((.12,.36,.40),(.55,.13,.10))):
    x=i*128;box(x,768,128,256,cc);c.set_source_rgb(*GOLD);c.set_line_width(5);c.rectangle(x+8,776,112,240);c.stroke();c.arc(x+64,866,38,0,7);c.stroke();text('雲' if i==0 else '剑',x+64,866,48,(.95,.82,.5),CJK)
# bảng nhiệm vụ 256,768 (256x256)
box(256,768,256,256,(.40,.27,.17))
for (x,y,w,h,a) in((276,790,70,92,-.05),(360,784,64,84,.04),(436,796,60,100,-.02),(284,900,84,100,.03),(388,890,96,110,-.03)):
    c.save();c.translate(x+w/2,y+h/2);c.rotate(a);c.set_source_rgb(.90,.84,.68);c.rectangle(-w/2,-h/2,w,h);c.fill();c.set_source_rgb(.62,.12,.1);c.arc(0,-h/2+8,5,0,7);c.fill();c.set_source_rgb(.25,.2,.18);c.set_line_width(3)
    for l in range(5):c.move_to(-w/2+9,-h/2+24+l*13);c.line_to(w/2-9-(l*7%19),-h/2+24+l*13);c.stroke()
    c.restore()
# bia đá 512,768 (256x256) ; đỉnh vàng 768,768
box(512,768,256,256,(.50,.53,.52));cols=['青雲直上','問道長生','逆天而行'];c.set_source_rgb(.18,.2,.2)
for i,t in enumerate(cols):
    for k,ch in enumerate(t):text(ch,512+206-i*78,802+k*62,50,(.16,.19,.19),CJK)
box(768,768,256,256,(.82,.55,.18))
a=arr(s)[...,:3];nz=cv2.GaussianBlur(rng.normal(0,1,(A,A)).astype(np.float32),(1,61),0)*5;a=a*(1+np.clip(nz,-.5,.5)[...,None]*.16)*(.92+.14*tnoise(A,16,11)[...,None]);save('arch.webp',a,90)
# ── lá cây atlas 1024: ô 512 : trúc, thông, đào, bụi ; ──
s,c=surf(1024)
def leaf(x,y,a,l,w,col):
    c.save();c.translate(x,y);c.rotate(a);c.move_to(0,0);c.curve_to(l*.25,-w,l*.6,-w*.8,l,0);c.curve_to(l*.6,w*.8,l*.25,w,0,0);c.set_source_rgb(*col);c.fill();c.move_to(l*.05,0);c.line_to(l*.92,0);c.set_source_rgba(1,1,.8,.18);c.set_line_width(1.5);c.stroke();c.restore()
def twig(x0,y0,x1,y1,w,col):c.move_to(x0,y0);c.line_to(x1,y1);c.set_source_rgb(*col);c.set_line_width(w);c.stroke()
for k in range(9):
    a=-math.pi/2+(k/8-.5)*2.5;ln=120+rng.random()*70;x0,y0=256,470;x1,y1=x0+math.cos(a)*ln*1.35,y0+math.sin(a)*ln*1.7;twig(x0,y0,x1,y1,3,(.42,.52,.25))
    for q in range(9):
        t=.25+.75*q/8;px,py=x0+(x1-x0)*t,y0+(y1-y0)*t;v=.75+rng.random()*.45
        leaf(px,py,a+(1 if q%2 else -1)*(.45+rng.random()*.5)+.15,74+rng.random()*46,8.5,(.33*v,.58*v,.20*v))
for k in range(260): # thông
    a=rng.random()*6.28;R=rng.random()**.6*205;x,y=768+math.cos(a)*R*1.12,256+math.sin(a)*R*.78;v=.6+rng.random()*.6
    for q in range(11):
        b=-math.pi/2+(q/10-.5)*2.4+rng.normal(0,.08);l=24+rng.random()*17;twig(x,y,x+math.cos(b)*l,y+math.sin(b)*l,2.2,(.13*v,.36*v,.24*v))
for k in range(16):a=rng.random()*6.28;twig(256,768,256+math.cos(a)*180,768+math.sin(a)*170,4,(.30,.19,.16))
for k in range(330): # hoa đào
    a=rng.random()*6.28;R=rng.random()**.6*222;x,y=256+math.cos(a)*R,768+math.sin(a)*R*.95;v=.82+rng.random()*.22;sz=9+rng.random()*9;ro=rng.random()*6
    for q in range(5):b=ro+q*1.2566;c.arc(x+math.cos(b)*sz*.75,y+math.sin(b)*sz*.75,sz*.62,0,7);c.set_source_rgb(min(1,.98*v+.05),.62*v+.12*rng.random(),.72*v);c.fill()
    c.arc(x,y,sz*.3,0,7);c.set_source_rgb(.80,.25,.38);c.fill()
for k in range(230): # bụi
    a=rng.random()*6.28;R=rng.random()**.55*205;x,y=768+math.cos(a)*R,768+math.sin(a)*R;v=.6+.55*rng.random();leaf(x,y,rng.random()*6.28,40+rng.random()*26,12,(.24*v,.50*v,.24*v))
a=arr(s);al=a[...,3];rgb=a[...,:3]*al[...,None];w=al.copy()
for _ in range(7):rgb=rgb+cv2.GaussianBlur(rgb,(0,0),4)*(w<.05)[...,None]*3;w=np.maximum(w,np.minimum(1,cv2.GaussianBlur(w,(0,0),4)*3))
rgb=np.where(al[...,None]>.5,a[...,:3],np.clip(rgb/np.maximum(w[...,None],.05),0,1));save('leaves.webp',np.dstack([rgb,al]),88)
# ── hiệu ứng: noise RGBA lặp 256; atlas hạt 512 (4x4 ô 128); trận đồ 1024 ──
sp=tnoise(256,8,30,5);wo=cv2.distanceTransform
pts=rng.random((40,2))*256;gy,gx=np.mgrid[0:256,0:256];D=np.full((256,256),1e9)
for p in pts:
    dx=np.minimum(abs(gx-p[0]),256-abs(gx-p[0]));dy=np.minimum(abs(gy-p[1]),256-abs(gy-p[1]));D=np.minimum(D,np.hypot(dx,dy))
vor=np.clip(D/34,0,1);Image.fromarray((np.dstack([sp,vor,tnoise(256,4,31,3),tnoise(256,16,33,4)])*255).astype(np.uint8)).save(f'{OUT}/noise.png')
P=128;at=np.zeros((512,512,4),np.float32);at[...,:3]=1;yy,xx=np.mgrid[0:P,0:P];x=(xx+.5)/P*2-1;y=(yy+.5)/P*2-1;r=np.hypot(x,y);th=np.arctan2(y,x)
nn=lambda s_,f=4:cv2.resize(tnoise(128,f,s_,4),(P,P));edge=np.clip((1-r)*4,0,1)
cells=[np.exp(-r*r*5)*edge, np.clip(np.exp(-r*r*60)+.6*np.exp(-r*r*7)*edge,0,1), np.clip(np.exp(-abs(y)*26)*np.clip(1-abs(x),0,1)**1.5,0,1), np.clip((np.exp(-abs(x*y)*70)*np.exp(-r*3.2)*1.6+np.exp(-r*r*40)),0,1)*edge,
 *[np.clip((1-r*1.05+(nn(40+i)-.5)*1.1)*1.5,0,1)*edge for i in range(4)],
 np.exp(-((r-.78)/.06)**2)*edge, np.clip(1-r,0,1)**.5*np.exp(-((r-.6)/.25)**2)*nn(50,8)*1.6*edge, np.clip(np.clip(1-abs(x)*1.0/(.02+np.clip((1-y)/2,0,1)*np.clip((1+y),0,1)**.5*.9),0,1)*1.3,0,1)*np.clip((1-abs(y))*5,0,1), np.clip((nn(60,8)-.35)*3*(1-r)*1.8,0,1)*edge,
 (abs(x)<.10*(1-y*.2))*(y<.95)*(y>-.6)*1.+((abs(x)<.10*np.clip((y+1)/.4,0,1))*(y<=-.6)), (np.hypot(x*1.7,y*1)<.8)*(np.hypot(x*1.7,y)>0)*np.clip(1-abs(x)*.6,0,1), np.clip(1-abs(r-.55)*7,0,1)*(np.sin(th*1.5+r*3)*.5+.5)*edge, np.clip(1-r,0,1)**3]
for i,ce in enumerate(cells):at[i//4*P:(i//4+1)*P,i%4*P:(i%4+1)*P,3]=ce
Image.fromarray((at*255).astype(np.uint8)).save(f'{OUT}/fx.png')
s,c=surf(1024);c.translate(512,512);c.set_source_rgb(1,1,1)
def ring(R,w):c.arc(0,0,R,0,6.2832);c.set_line_width(w);c.stroke()
for R,w in((500,6),(484,2),(400,3),(388,2),(250,4),(150,3)):ring(R,w)
for i in range(8): # bát quái
    c.save();c.rotate(i*math.pi/4);c.set_line_width(9)
    for k in range(3):
        y_=-300-k*26
        if (i>>k)&1:c.move_to(-46,y_);c.line_to(46,y_);c.stroke()
        else:c.move_to(-46,y_);c.line_to(-9,y_);c.move_to(9,y_);c.line_to(46,y_);c.stroke()
    c.restore()
for i in range(24):
    c.save();c.rotate(i*math.pi/12);c.select_font_face(CJK);c.set_font_size(54);t='甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥天地'[i];e=c.text_extents(t);c.move_to(-e[2]/2-e[0],-418);c.show_text(t);c.restore()
for k in(0,1):
    c.move_to(*(250*math.cos(k*math.pi/8*2),250*math.sin(k*math.pi/8*2)))
    for i in range(1,5):a_=k*math.pi/4+i*math.pi/2;c.line_to(250*math.cos(a_),250*math.sin(a_))
    c.close_path();c.set_line_width(4);c.stroke()
c.arc(0,0,140,math.pi/2,-math.pi/2);c.arc(0,-70,70,-math.pi/2,math.pi/2);c.arc_negative(0,70,70,-math.pi/2,math.pi/2);c.fill();c.arc(0,-70,20,0,7);c.fill();c.set_operator(cairo.OPERATOR_DEST_OUT);c.arc(0,70,20,0,7) ;c.fill()
Image.fromarray((arr(s)[...,3]*255).astype(np.uint8)).save(f'{OUT}/circle.webp',quality=85)
