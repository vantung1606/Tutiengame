"""Dựng nhân vật tu tiên từ thân VRoid CC0: giữ mặt/tay/tóc mái, tự dựng y phục, tóc dài, quan, giày.
Nguồn .vrm không nằm trong repo (xem CREDITS.md). Chạy: python3 build.py <thư mục vrm> <thư mục ra>"""
import sys,os,json,struct,math
import numpy as np
from PIL import Image
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix
from glb import GLB
SRC,OUT=sys.argv[1],sys.argv[2]
V3=lambda *a:np.array(a,float)
def nrm(v): return v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-9)
def smooth(e0,e1,x): t=np.clip((x-e0)/(e1-e0),0,1);return t*t*(3-2*t)

class Mesh:
    """tập đỉnh/tam giác đang gom, có trọng số xương dạng dict-of-columns dày"""
    def __init__(s,nb): s.P=[];s.N=[];s.U=[];s.W=[];s.C=[];s.F=[];s.n=0;s.nb=nb
    def add(s,P,F,U,W,C=(1,0,0),N=None,flip=False):
        P=np.asarray(P,float);F=np.asarray(F,int).reshape(-1,3)
        if flip:F=F[:,::-1]
        if N is None:N=normals(P,F)
        s.P.append(P);s.N.append(N);s.U.append(np.asarray(U,float));s.W.append(W)
        s.C.append(np.tile(np.array(C,float),(len(P),1)) if np.ndim(C)==1 else C);s.F.append(F+s.n);s.n+=len(P)
    def done(s): return dict(P=np.concatenate(s.P),N=np.concatenate(s.N),U=np.concatenate(s.U),W=np.concatenate(s.W),C=np.concatenate(s.C),F=np.concatenate(s.F))
def normals(P,F,weld=True):
    n=np.zeros_like(P);fn=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]])
    if weld:
        _,inv=np.unique(np.round(P,5),axis=0,return_inverse=True);inv=inv.ravel();m=np.zeros((inv.max()+1,3))
        for k in range(3):np.add.at(m,inv[F[:,k]],fn)
        return nrm(m[inv])
    for k in range(3):np.add.at(n,F[:,k],fn)
    return nrm(n)
def lap(P,F,it,lam=.5,fix=None):
    e=np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]);e=np.concatenate([e,e[:,::-1]]);A=coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),shape=(len(P),)*2).tocsr();A.data[:]=1
    d=np.asarray(A.sum(1)).ravel()[:,None];d[d==0]=1
    for _ in range(it):
        Q=P+lam*(A@P/d-P)
        if fix is not None:Q[fix]=P[fix]
        P=Q
    return P
def grid(nu,nv,closed):
    F=[];w=nu+1
    for j in range(nv):
        for i in range(nu):
            a=j*w+i;F+=[(a,a+1,a+w+1),(a,a+w+1,a+w)]
    return np.array(F)
def clip(P,F,attrs,f):
    """giữ phần f<0, cắt tam giác tại f=0"""
    P=list(P);A=[list(a) for a in attrs];f=list(f);out=[];cache={}
    def cut(a,b):
        k=(min(a,b),max(a,b))
        if k not in cache:
            t=f[a]/(f[a]-f[b]);cache[k]=len(P);P.append(P[a]+(P[b]-P[a])*t)
            for x in A:x.append(x[a]+(x[b]-x[a])*t)
            f.append(0)
        return cache[k]
    for t in F:
        s=[f[i]<0 for i in t];n=sum(s)
        if n==3:out.append(t)
        elif n==1:
            k=s.index(True);a,b,c=t[k],t[(k+1)%3],t[(k+2)%3];out.append((a,cut(a,b),cut(a,c)))
        elif n==2:
            k=s.index(False);a,b,c=t[k],t[(k+1)%3],t[(k+2)%3];p,q=cut(a,b),cut(a,c);out+=[(p,b,c),(p,c,q)]
    return np.array(P),np.array(out),[np.array(a) for a in A]

FINGERS=['Thumb','Index','Middle','Ring','Little']
BASE=[('hips','C_Hips',None),('spine','C_Spine','hips'),('chest','C_Chest','spine'),('upperChest','C_UpperChest','chest'),('neck','C_Neck','upperChest'),('head','C_Head','neck')]
for S,s in(('L','l'),('R','r')):
    BASE+=[(s+'_shoulder',S+'_Shoulder','upperChest'),(s+'_upperArm',S+'_UpperArm',s+'_shoulder'),(s+'_lowerArm',S+'_LowerArm',s+'_upperArm'),(s+'_hand',S+'_Hand',s+'_lowerArm')]
    for f in FINGERS:
        for k in(1,2,3):BASE.append((f'{s}_{f.lower()}{k}',f'{S}_{f}{k}',f'{s}_{f.lower()}{k-1}' if k>1 else s+'_hand'))
    BASE+=[(s+'_upperLeg',S+'_UpperLeg','hips'),(s+'_lowerLeg',S+'_LowerLeg',s+'_upperLeg'),(s+'_foot',S+'_Foot',s+'_lowerLeg'),(s+'_toes',S+'_ToeBase',s+'_foot')]

def build(name,vrm,o):
    g=GLB(os.path.join(SRC,vrm));j=g.j;R=np.diag([-1.,1,-1])          # quay mặt về +Z, trái = +X
    sc=o.get('scale',1.0)
    bones=[];bi={}
    def bone(n,p,pos):
        bi[n]=len(bones);bones.append((n,bi[p] if p else -1,np.array(pos,float)));return bi[n]
    n2b={}
    for n,src,p in BASE:
        node=g.name['J_Bip_'+src];bone(n,p,R@g.world(node)[:3,3]);n2b[node]=bi[n]
    for s,S in(('l','L'),('r','R')):
        node=g.name[f'J_Adj_{S}_FaceEye'];bone(s+'_eye','head',R@g.world(node)[:3,3]);n2b[node]=bi[s+'_eye']
    pos=lambda n:bones[bi[n]][2]
    NC=o.get('skirtChains',10)
    waist=pos('spine')[1]-.055;ankle=pos('l_foot')[1]
    def nodebone(i):
        while i not in n2b:
            if i not in g.parent:return 0
            i=g.parent[i]
        return n2b[i]
    # xương phụ: tà áo, tay áo, tóc, đai
    hemY=o.get('hem',.13);lv=[waist-.02,waist-.02-(waist-hemY)*.34,waist-.02-(waist-hemY)*.68]
    def skR(y):return np.interp(-y,[-(waist+.05),-waist,-(waist-.16),-hemY],[.0,.006,.035,o.get('flare',.112)])
    # --- đọc mesh thân
    def prims(mesh,flt):
        m=[k for k in j['meshes'] if k['name'].startswith(mesh)][0];sk=[n['skin'] for n in j['nodes'] if n.get('mesh')==j['meshes'].index(m)][0];jt=j['skins'][sk]['joints'];mp=np.array([nodebone(x) for x in jt])
        for p in m['primitives']:
            mn=j['materials'][p['material']]['name']
            if not flt(mn):continue
            a=p['attributes'];P=g.acc(a['POSITION']).astype(float)@R.T;N=g.acc(a['NORMAL']).astype(float)@R.T;U=g.acc(a['TEXCOORD_0']);F=g.acc(p['indices']).reshape(-1,3).astype(int)
            J=g.acc(a['JOINTS_0']);W=g.acc(a['WEIGHTS_0']);T=[g.acc(t['POSITION']).astype(float)@R.T for t in p.get('targets',[])] 
            u=np.unique(F);mpv=np.full(len(P),-1);mpv[u]=np.arange(len(u))
            yield mn,P[u],N[u],U[u],mpv[F],mp[J[u]],W[u],[t[u] for t in T]
    B=[x for x in prims('Body',lambda m:'Body' in m and 'SKIN' in m)]
    P=[];F=[];n=0;J=[];W=[];U=[];N=[]
    for b in B:P.append(b[1]);N.append(b[2]);U.append(b[3]);F.append(b[4]+n);J.append(b[5]);W.append(b[6]);n+=len(b[1])
    P,N,U,F,J,W=map(np.concatenate,(P,N,U,F,J,W))
    # hàn đỉnh để làm mượt
    _,ix,inv=np.unique(np.round(P,4),axis=0,return_index=True,return_inverse=True);inv=inv.ravel()
    bP=P[ix];bF=inv[F];bF=bF[(bF[:,0]!=bF[:,1])&(bF[:,1]!=bF[:,2])&(bF[:,0]!=bF[:,2])]
    # --- xương mô phỏng
    cz=pos('hips')[2]
    torso=bP[(abs(bP[:,0])<.21)]
    def loft(y,th,pad=0):
        """bán kính thân quanh trục tại cao độ y, góc th (0 = trước)"""
        m=abs(torso[:,1]-y)<.03;q=torso[m];d=np.stack([np.sin(th),np.cos(th)],-1)
        rx=max(.05,abs(q[:,0]).max());zf=(q[:,2]-cz).max();zb=-(q[:,2]-cz).min();rz=np.where(np.cos(th)>0,zf,zb)
        return 1/np.sqrt((d[...,0]/rx)**2+(d[...,1]/rz)**2)+pad
    Yw=np.linspace(waist-.16,waist+.1,14)
    def robeR(y,th):
        y0=np.clip(y,waist-.16,waist+.1);r=np.stack([loft(v,th) for v in Yw]);r=(r+np.roll(r,1,0)+np.roll(r,-1,0))/3 if False else r
        k=np.clip((y0-Yw[0])/(Yw[1]-Yw[0]),0,len(Yw)-1.001);i=np.floor(k).astype(int);t=k-i
        return (r[i,np.arange(len(th))]*(1-t)+r[i+1,np.arange(len(th))]*t) if np.ndim(y) else r[int(i)]*(1-t)+r[int(i)+1]*t
    rMax=lambda th:np.max(np.stack([loft(v,th) for v in Yw]),0)
    ell=lambda th,rx,rz:1/np.sqrt((np.sin(th)/rx)**2+(np.cos(th)/rz)**2)
    hx=abs(torso[abs(torso[:,1]-(waist-.12))<.05][:,0]).max();hz=(torso[abs(torso[:,1]-(waist-.12))<.05][:,2]);hz=(hz.max()-hz.min())/2+.01
    wq=torso[abs(torso[:,1]-waist-.03)<.04];wx=abs(wq[:,0]).max();wz=(wq[:,2].max()-wq[:,2].min())/2
    wq2=torso[abs(torso[:,1]-waist-.095)<.03];tx=abs(wq2[:,0]).max();tz=(wq2[:,2].max()-wq2[:,2].min())/2
    czz=cz+ ( (wq[:,2].max()+wq[:,2].min())/2-cz)
    def rSk(y,th,ex=0):
        t=smooth(waist+.05,waist-.16,y);fl=max(0,(waist-.14-y)/(waist-.14-hemY));f=o.get('flare',.112)*fl**1.05
        rx=wx+(hx-wx)*t+.022+f;rz=wz+(hz-wz)*t+.022+f*1.02
        return ell(th,rx+ex,rz+ex)
    sk=[]
    for c in range(NC):
        th=2*math.pi*c/NC;ch=[]
        for k,y in enumerate(lv):
            r=rSk(y,np.array([th]))[0];ch.append(bone(f'sk{c}_{k}','hips' if k==0 else f'sk{c}_{k-1}',(math.sin(th)*r,y,czz+math.cos(th)*r)))
        r=rSk(hemY,np.array([th]))[0];ch.append(bone(f'sk{c}_3',f'sk{c}_2',(math.sin(th)*r,hemY,czz+math.cos(th)*r)));sk.append(ch)
    sleeveW=o.get('sleeve',.17)
    for s,sg in(('l',1),('r',-1)):
        a,b=pos(s+'_lowerArm'),pos(s+'_hand');x=a+(b-a)*.86
        bone(s+'_sleeve0',s+'_lowerArm',x+V3(0,-.04,0));bone(s+'_sleeve1',s+'_sleeve0',x+V3(sg*.01,-.04-sleeveW*.45,0));bone(s+'_sleeve2',s+'_sleeve1',x+V3(sg*.02,-.05-sleeveW*.95,0))
    hd=pos('head');nb0=len(bones)
    HC=5
    if o.get('longHair',1):
        L=o.get('hairLen',.62)
        for c in range(HC):
            a=(c/(HC-1)-.5)*2.3;pr='head'
            for k in range(5):
                t=k/4;bone(f'hr{c}_{k}',pr,(math.sin(a)*(.085+.03*t),hd[1]+.05-L*t,hd[2]-.012-math.cos(a)*(.075+.045*t)));pr=f'hr{c}_{k}'
    for c,x in enumerate((.07,-.07)):
        pr='hips'
        for k in range(4):bone(f'rb{c}_{k}',pr,(x,waist-.0-.14*k,czz+rSk(waist,np.array([.5]))[0]+.02+.02*k));pr=f'rb{c}_{k}'
    NB=len(bones);D=np.zeros((len(P),NB))
    for k in range(4):np.add.at(D,(np.arange(len(P)),J[:,k]),W[:,k])
    bW=np.zeros((len(bP),NB));bW[:]=D[ix]
    tree=cKDTree(bP)
    def near(Q,k=6):
        d,i=tree.query(Q,k);w=1/(d+.004)**2;w/=w.sum(1,keepdims=True);return (bW[i]*w[...,None]).sum(1)
    def one(names,Q):
        w=np.zeros((len(Q),NB))
        for n,v in names:w[:,bi[n]]+=v
        return w
    # ===== DA =====
    skin=Mesh(NB)
    neckY=pos('neck')[1];ua=pos('l_upperArm')[0];wr=abs(pos('l_hand')[0]);dom=D.argmax(1)
    vC=V3(-.012,o.get('vneck',pos('upperChest')[1]+.035),0)
    keep=(abs(P[:,0])>wr-.10)|((P[:,1]>o.get('innerV',vC[1]+.045)-.03+abs(P[:,0])*.8)&(abs(P[:,0])<.10)&(P[:,2]>cz-.02))|((P[:,1]>neckY-.05)&(abs(P[:,0])<.1))
    f=F[keep[F].all(1)];u=np.unique(f);mp=np.full(len(P),-1);mp[u]=np.arange(len(u))
    UB=U[u]*[.5,.5]+[.5,0];skin.add(P[u],mp[f],UB,D[u],(0,0,0),N[u])
    face=[x for x in prims('Face',lambda m:'Face_00_SKIN' in m)]
    fm=Mesh(NB);tg=[];TI=[10,23,2,3,1]
    for b in face:
        d=np.zeros((len(b[1]),NB))
        for k in range(4):np.add.at(d,(np.arange(len(d)),b[5][:,k]),b[6][:,k])
        fm.add(b[1],b[4],b[3]*[.5,.5],d,(0,0,0),b[2]);tg.append([b[7][t] for t in TI])
    faceT=[np.concatenate([x[k] for x in tg]) for k in range(len(TI))]
    ov=Mesh(NB);tg=[]
    RECT={'EyeWhite':(0,.75,.25,.125),'FaceMouth':(.25,.75,.25,.25),'EyeIris':(0,.5,.5,.25),'EyeHighlight':(.5,.5,.5,.25),'FaceEyeline':(0,.875,.25,.125),'FaceEyelash':(.5,.875,.5,.125),'FaceBrow':(.5,.75,.5,.125)}
    fp=list(prims('Face',lambda m:True))
    for key,r in RECT.items():
        for b in fp:
            if key not in b[0]:continue
            d=np.zeros((len(b[1]),NB))
            for k in range(4):np.add.at(d,(np.arange(len(d)),b[5][:,k]),b[6][:,k])
            uv=b[3].copy();uv=np.clip(uv,0,1)*[r[2],r[3]]+[r[0],r[1]]
            ov.add(b[1],b[4],uv,d,(1 if 'Eye' in key and 'line' not in key and 'lash' not in key else 0,0,0),b[2]);tg.append([b[7][t] for t in TI])
    ovT=[np.concatenate([x[k] for x in tg]) for k in range(len(TI))]
    # ===== TÓC =====
    hair=Mesh(NB);top=0
    for b in prims('Hair',lambda m:not(o.get('dropHair02') and 'HAIR_02' in m)):
        P_=b[1]
        if o.get('ahoge') and P_[:,1].max()>o['ahoge']:continue
        uv=b[3].copy();w=one([('head',1)],P_)
        if o.get('hairFollow'):   # tóc dài có sẵn: gắn phần dưới vào chuỗi
            t=np.clip((hd[1]+.05-P_[:,1])/o.get('hairLen',.62),0,1)*4;a=np.arctan2(P_[:,0],-(P_[:,2]-hd[2]+.02));c=np.clip((a/2.3+.5)*(HC-1),0,HC-1.001)
            w=hairW(t,c,NB,bi,HC,free=smooth(.35,1.2,t))
        hair.add(P_,b[4],uv,w,(0,0,1),b[2]);top=max(top,P_[:,1].max())
    for b in prims('Body',lambda m:'HairBack' in m):
        P_=b[1];w=one([('head',1)],P_)
        if o.get('hairFollow'):
            t=np.clip((hd[1]+.05-P_[:,1])/o.get('hairLen',.62),0,1)*4;a=np.arctan2(P_[:,0],-(P_[:,2]-hd[2]+.02));c=np.clip((a/2.3+.5)*(HC-1),0,HC-1.001);w=hairW(t,c,NB,bi,HC,free=smooth(.35,1.2,t))
        hair.add(P_,b[4],b[3]*[0.05,.3]+[.3,.35],w,(0,0,1),b[2])
    rng=np.random.default_rng(o.get('seed',7))
    def strand(path,wid,th,outn,W,uo=None,taper=.65):
        """lọn tóc: tiết diện thoi 6 cạnh dọc theo đường cong"""
        n=len(path);tan=nrm(np.gradient(path,axis=0));side=nrm(np.cross(tan,outn));nn=np.cross(side,tan);t=np.linspace(0,1,n)
        w=wid*np.where(t<.12,.55+.45*t/.12,1)*np.clip(1-((t-taper)/(1-taper)),0,1)**.8;w=np.where(t<taper,wid*np.where(t<.12,.55+.45*t/.12,1),w);h=th*(w/wid)
        cs=[(-1,0),(-.5,.8),(.5,.8),(1,0),(0,-.6)];Q=[];UV=[];uo=rng.random()*.8 if uo is None else uo
        for i in range(n):
            for a,(x,y) in enumerate(cs+cs[:1]):Q.append(path[i]+side[i]*x*w[i]+nn[i]*y*h[i]);UV.append((uo+a/5*.14,.05+.9*t[i]))
        Q=np.array(Q);F_=grid(5,n-1,True);hair.add(Q,F_,UV,np.repeat(W,6,0),(0,0,1),None);
    if o.get('longHair',1) and not o.get('hairFollow'):
        L=o.get('hairLen',.62);bun=o.get('bun',1)
        for layer,(ns,rad,len_,wd) in enumerate(((13,.0,1.0,.027),(12,.007,.9,.025),(9,.013,.76,.023))):
            for i in range(ns):
                a=((i+.5*(layer%2))/(ns-1)-.5)*2.55*(1-.06*layer)+rng.normal(0,.03);l=len_*(1+rng.normal(0,.05))*(1-.18*abs(a/1.3)**2);n=13;t=np.linspace(0,1,n)
                y=hd[1]+.10-.0*t-(L*l+.05)*t
                flare=.095+rad+.012*np.sin(t*3.0+i)+.022*t**1.5;zz=.088+rad+.05*np.sin(np.minimum(t*1.6,1.57))*.9
                ax=a+.05*np.sin(t*5+i*1.7)*t
                path=np.stack([np.sin(ax)*flare*(1-.12*smooth(.1,.45,t)),y,hd[2]+.012-np.cos(ax)*zz-.018*smooth(.2,.5,t)],-1)
                path[:,2]-=.0;outn=np.stack([np.sin(ax),np.zeros(n),-np.cos(ax)],-1)
                tt=np.clip((hd[1]+.05-y)/L,0,1.0)*4;c=np.clip((ax/2.3+.5)*(HC-1),0,HC-1.001)
                strand(path,wd,.009,outn,hairW(tt,c,NB,bi,HC,free=smooth(.0,.5,tt)))
        # hai lọn mai trước ngực
        if o.get('sideLocks',1):
            for sg in(1,-1):
                for q in range(2):
                    n=11;t=np.linspace(0,1,n);x=sg*(.088-.006*q+.004*np.sin(t*4));y=hd[1]+.075-t*(.30-.06*q);z=hd[2]+.045+.012*q+.03*smooth(0,.6,t)
                    pth=np.stack([x,y,z],-1);c=np.full(n,0 if sg<0 else HC-1.001);strand(pth,.0085,.004,np.tile(V3(sg*.8,0,.6),(n,1)),one([('head',1)],pth))
        if bun: # búi tóc
            c0=V3(0,top-.028,hd[2]-.035)
            for i in range(9):
                a=2*math.pi*i/9;n=9;t=np.linspace(0,1,n);r=.004+.036*np.sin(t*math.pi)**.8
                pth=np.stack([c0[0]+np.cos(a+t*1.6)*r,c0[1]-.012+t*.078,c0[2]-np.sin(a+t*1.6)*r-.012*t],-1);outn=np.stack([np.cos(a+t*1.6),0*t,-np.sin(a+t*1.6)],-1)
                strand(pth,.017,.008,outn,one([('head',1)],pth),taper=.95)
            for i in range(14): # tóc vuốt ngược lên búi
                a=(i/13-.5)*5.2;n=9;t=np.linspace(0,1,n);r=.100-.082*t**1.3
                pth=np.stack([np.sin(a)*r*.93,top-.075+.066*np.sin(t*1.5),hd[2]-.012-.022*t-np.cos(a)*r],-1);outn=np.stack([np.sin(a)+0*t,.6+t*.5,-np.cos(a)+0*t],-1)
                strand(pth,.021,.006,nrm(outn),one([('head',1)],pth),taper=.98)
    if o.get('beard'):
        hp=pos('head');chin=hp+V3(0,-.045,.098)
        for i in range(11):
            a=(i/10-.5)*1.9;n=11;t=np.linspace(0,1,n);l=.24*(1-.45*abs(a))
            pth=np.stack([np.sin(a)*(.034-.018*t),chin[1]+.012*abs(a)-l*t,chin[2]-.035*(1-np.cos(a))+.022*np.sin(t*2.2)],-1);strand(pth,.0095,.005,np.tile(V3(math.sin(a),0,math.cos(a)),(n,1)),one([('head',1)],pth))
        for sg in(1,-1):
            for q in range(2):
                n=9;t=np.linspace(0,1,n);pth=np.stack([sg*(.006+.03*np.sin(t*1.8)),chin[1]+.034-.13*t**1.5-.004*q,chin[2]+.014-.022*t],-1);strand(pth,.0045,.003,np.tile(V3(0,0,1),(n,1)),one([('head',1)],pth))
    # ===== Y PHỤC =====  UV: xem paint.py. Màu đỉnh: (1,phụ kiện,..)
    cl=Mesh(NB)
    # thân áo: từ lưới thân nới ra
    reg=(bP[:,1]>waist-.03)&(bP[:,1]<neckY+.02)&(abs(bP[:,0])<ua+.13)
    f=bF[reg[bF].all(1)];u=np.unique(f);mp=np.full(len(bP),-1);mp[u]=np.arange(len(u));f=mp[f];Q=lap(bP[u],f,o.get('sm',14),.5);w=bW[u]
    nn=lap(normals(Q,f),f,6);nn=nrm(nn);T0=Q.copy()
    pad=.013+.007*smooth(ua-.05,ua,abs(Q[:,0]))-.016*smooth(ua+.05,ua+.12,abs(Q[:,0]))+.004*smooth(waist+.18,waist+.05,Q[:,1])
    Q=Q+nn*pad[:,None]
    def neckF(Q,wide,vy,slope):
        fr=smooth(-.02,.03,Q[:,2]-(cz+.0));x=Q[:,0]-vC[0];yF=vy+np.maximum(abs(x)-0,0)*slope;yB=neckY-.004+.0*x
        yF=np.where(abs(x)>wide,99,yF);yB=np.where(abs(Q[:,0])>wide+.004,99,yB)
        return Q[:,1]-np.where(fr>.5,np.minimum(yF,99),yB)
    slope=(neckY-.012-vC[1])/.066
    fv=neckF(Q,.092,vC[1],slope)
    tu=np.arctan2(Q[:,0],Q[:,2]-cz);UVt=np.stack([.25+tu/(2*math.pi)*.5,.02+.30*(1-(Q[:,1]-waist+.03)/(neckY+.05-waist))],-1)
    arm=abs(Q[:,0])>ua+.02;UVt[arm]=np.stack([.60+.3*((Q[arm,2]-cz)/.25+.5)*.5,np.full(arm.sum(),.05)],-1)
    iv=o.get('innerV',vC[1]+.045);Qi=T0+nn*.0065;fi=neckF(Qi,.080,iv,slope*.9);Qi2,f2,(wi2,)=clip(Qi,f,[w],fi);ok=(Qi2[f2][:,:,1].min(1)>vC[1]-.08)&(Qi2[f2][:,:,2].mean(1)>cz-.01)&(abs(Qi2[f2][:,:,0]).max(1)<.115);cl.add(Qi2,f2[ok],np.tile([.05,.952],(len(Qi2),1)),wi2,C=(.5,0,0))
    # tránh mép UV vắt ngang lưng
    Qc,fc,(wc,uc)=clip(Q,f,[w,UVt],fv)
    uu=uc[fc][:,:,0];bad=(uu.max(1)-uu.min(1))>.25;uc2=uc.copy();fc2=fc.copy();ex=[]
    for t in np.where(bad)[0]:
        for k in range(3):
            v=fc[t][k]
            if uc[v,0]<.25:ex.append((t,k,v))
    if ex:
        base=len(Qc);Qc=np.concatenate([Qc,Qc[[e[2] for e in ex]]]);wc=np.concatenate([wc,wc[[e[2] for e in ex]]]);uc2=np.concatenate([uc2,uc[[e[2] for e in ex]]+[.5,0]])
        for i,(t,k,v) in enumerate(ex):fc2[t][k]=base+i
    cl.add(Qc,fc2,uc2,wc)
    import trimesh
    robe=trimesh.Trimesh(Q,f,process=False);inner=trimesh.Trimesh(T0+nn*.006,f,process=False)
    def onto(m,pts,off):
        c,d,ti=trimesh.proximity.closest_point(m,pts);n=m.face_normals[ti];return c+n*off
    def band(pts,width,uvr,m=robe,off=.006,thick=.004,W=None,flipn=False):
        """dải cổ áo chạy theo mặt áo; uvr=(u0,u1,v0,v1)"""
        pts=np.array(pts);l=np.r_[0,np.cumsum(np.linalg.norm(np.diff(pts,axis=0),axis=1))];n=34;s=np.linspace(0,l[-1],n);p=np.stack([np.interp(s,l,pts[:,k]) for k in range(3)],-1)
        for _ in range(3):p[1:-1]=(p[:-2]+2*p[1:-1]+p[2:])/4
        fr=p[:,2]>cz+.03
        if fr.any():
            o_=p[fr].copy();o_[:,2]=1.;loc,ri,_t=m.ray.intersects_location(o_,np.tile([0,0,-1.],(len(o_),1)),multiple_hits=False);q=p[fr];q[ri]=loc;p[fr]=q
        c,_,ti=trimesh.proximity.closest_point(m,p);nr=m.face_normals[ti]
        for _ in range(6):c[1:-1]=(c[:-2]+2*c[1:-1]+c[2:])/4
        for _ in range(6):nr[1:-1]=nr[:-2]+2*nr[1:-1]+nr[2:];nr=nrm(nr)
        tan=nrm(np.gradient(c,axis=0));sd=nrm(np.cross(nr,tan));Qs=[];Us=[]
        prof=[(-.5,-.004),(-.5,off),(-.2,off+thick),(.2,off+thick),(.5,off),(.5,-.004)]
        for i in range(n):
            for k,(a,b) in enumerate(prof):
                q=c[i]+sd[i]*a*width;Qs.append(q+nr[i]*b);Us.append((uvr[0]+(uvr[1]-uvr[0])*s[i]/.5,uvr[2]+(uvr[3]-uvr[2])*np.clip(a+.5,0,1)))
        Qs=np.array(Qs)
        # bám mặt: chiếu lại các mép
        c2,_,ti=trimesh.proximity.closest_point(m,Qs);n2=m.face_normals[ti];b=np.tile([x[1] for x in prof],n);Qs=.35*Qs+.65*(c2+n2*b[:,None]);G_=Qs.reshape(n,6,3)
        for _ in range(8):G_[1:-1]=(G_[:-2]+2*G_[1:-1]+G_[2:])/4
        Qs=G_.reshape(-1,3)
        G=grid(5,n-1,False);t0=G[2*5*(n//2)+4];fl=np.dot(np.cross(Qs[t0[1]]-Qs[t0[0]],Qs[t0[2]]-Qs[t0[0]]),nr[n//2])<0;cl.add(Qs,G,Us,near(Qs) if W is None else W(Qs),flip=fl)
    z=.3;nk=.074
    back=[(nk*math.sin(a)*1.0,neckY+.004-.004*math.cos(a),cz-.02-.085*math.cos(a)) for a in np.linspace(0,1.45,7)]
    ln=lambda a,b,n:[tuple(np.array(a)+(np.array(b)-np.array(a))*t) for t in np.linspace(0,1,n)]
    L_=[(nk,neckY-.010,cz+.02)]+ln((.068,neckY-.03,z),(-.012,vC[1]-.006,z),7)
    outer=back+L_+ln((-.012,vC[1]-.006,z),(-wx*.80,waist+.085,z),8)[1:]
    Rr=[(-x,y,zz) for x,y,zz in back]+[(-nk,neckY-.010,cz+.02)]+ln((-.075,neckY-.03,z),(-.004,vC[1]-.018,z),7)
    # cổ trong trắng
    up=lambda pts,dx,dy:[(x*(1-dx),y+dy,zz) for x,y,zz in pts]
    band(up(outer[:14],.16,.016),.030,(0,.1,.985,.945),off=.0035,thick=.002)
    band(up(Rr[:14],.16,.016),.030,(0,.1,.985,.945),off=.0015,thick=.002)
    band(Rr,.040,(0,1,.875,.935),off=.004,thick=.003)
    band(outer,.044,(0,1,.875,.935),off=.009,thick=.004)
    # tay áo
    for s,sg in(('l',1),('r',-1)):
        a,e,h=pos(s+'_upperArm'),pos(s+'_lowerArm'),pos(s+'_hand');nu,nv=22,18;Qs=[];Us=[];Ws=[]
        bracer=o.get('bracer')
        end=h+(h-e)*(.0 if not bracer else -.02)
        for jv in range(nv+1):
            t=jv/nv;x0=a[0]-sg*.005;x=x0+(end[0]-x0)*t;cy=np.interp(abs(x),[abs(a[0]),abs(e[0]),abs(h[0])],[a[1],e[1],h[1]]);cz_=np.interp(abs(x),[abs(a[0]),abs(e[0]),abs(h[0])],[a[2],e[2],h[2]])
            r=np.interp(t,[0,.07,.16,.30,.6,1],[.030,.050,.0645,.067,.066,.064]);fl=smooth(.32,1,t)**1.3
            if bracer:r=np.interp(t,[0,.07,.16,.45,.58,.62,1],[.03,.050,.0645,.074,.062,.047,.041]);fl=0
            for iu in range(nu+1):
                th=2*math.pi*iu/nu;c,sn=math.cos(th),math.sin(th)     # th=0 phía trên
                fold=1+.03*math.sin(th*5+t*9)*(1 if not bracer or t<.55 else .1)
                y=c*r*fold;zz=sn*r*fold*(1+.25*fl)
                drop=max(0,-c)
                y-=fl*sleeveW*drop**.8
                zz*=1-.45*fl*max(0,-c)**2
                xx=x+sg*fl*.035*drop
                q=V3(xx,cy+y,cz_+zz);Qs.append(q);Us.append((.5+.5*iu/nu,.02+.30*t))
                w=np.zeros(NB);ax=abs(x);ts=smooth(abs(e[0])-.05,abs(e[0])+.05,ax);w[bi[s+'_upperArm']]=1-ts;w[bi[s+'_lowerArm']]=ts
                sh=smooth(.10,-.02,ax-abs(a[0]))*.35;w*=1-sh;w[bi[s+'_shoulder']]+=sh
                if not bracer:
                    k=smooth(.02,sleeveW,-(y+r))*fl*.0+smooth(0.02,sleeveW*.55,-y)*smooth(.35,.95,t);k2=smooth(sleeveW*.5,sleeveW*1.1,-y)*smooth(.6,1,t)
                    w*=1-k;w[bi[s+'_sleeve0']]+=k*(1-k2);w[bi[s+'_sleeve1']]+=k*k2
                Ws.append(w)
        Qs=np.array(Qs);Us=np.array(Us);Ws=np.array(Ws);G=grid(nu,nv,True)
        cl.add(Qs,G,Us,Ws,flip=sg<0)
        # mặt trong ống tay (lớp lót) để không thấy rỗng
        m=np.arange(len(Qs))>=(nu+1)*(nv//2);Gi=G[m[G].all(1)];ui=np.unique(Gi);mm=np.full(len(Qs),-1);mm[ui]=np.arange(len(ui));cen=Qs[ui].copy()
        ns=normals(Qs,G if sg>0 else G[:,::-1]);cl.add(Qs[ui]-ns[ui]*.003,mm[Gi],Us[ui]*0+[.75,.965],Ws[ui],flip=sg>0)
        if bracer:
            for (x0,x1,rr,vv) in((.60,1.0,.045,(.40,.48)),):
                n1=6;Qb=[];Ub=[]
                for jv in range(n1+1):
                    t=jv/n1;x=a[0]+(end[0]-a[0])*(x0+(x1-x0)*t);cz_=np.interp(abs(x),[abs(e[0]),abs(h[0])],[e[2],h[2]]);r=rr*(1.12-.2*t)+(.004 if jv in(0,n1) else 0)
                    for iu in range(nu+1):th=2*math.pi*iu/nu;Qb.append((x,e[1]+math.cos(th)*r,cz_+math.sin(th)*r));Ub.append((iu/nu*.5,.94+.0*t if 0 else .892+.03*t))
                Qb=np.array(Qb);cl.add(Qb,grid(nu,n1,True),Ub,one([(s+'_lowerArm',1)],Qb),flip=sg<0,C=(1,.6,0))
    # tà áo
    def skirtW(y,th):
        w=np.zeros((len(y),NB));c=(th/(2*math.pi)*NC)%NC;c0=np.floor(c).astype(int);ct=c-c0;Y=lv+[hemY]
        for i in range(len(y)):
            v=y[i]
            hp=float(smooth(lv[0]-.06,lv[0]+.02,v))
            seg=0 if v>lv[1] else 1 if v>lv[2] else 2
            tt=(Y[seg]-v)/(Y[seg]-Y[seg+1]) if v<Y[0] else 0
            b=np.zeros(3);b[seg]=1
            if seg<2 and tt>.7:b[seg]=1-(tt-.7)/.6;b[seg+1]=(tt-.7)/.6
            if seg>0 and tt<.3:b[seg]=.5+tt/.6;b[seg-1]=.5-tt/.6
            for cc,wt in((c0[i]%NC,1-ct[i]),((c0[i]+1)%NC,ct[i])):
                for k in range(3):w[i,sk[cc][k]]+=wt*b[k]*(1-hp)
            w[i,bi['hips']]+=hp
        return w
    def skirt(y0,y1,a0,a1f,ex,uv,nu=60,nv=16,pleat=.012,lining=True,C=(1,0,0)):
        Qs=[];Us=[];YY=[];TT=[]
        for jv in range(nv+1):
            t=jv/nv;y=y0+(y1-y0)*t;lo,hi=a0(t),a1f(t)
            for iu in range(nu+1):
                s=iu/nu;th=lo+(hi-lo)*s;q=rSk(y,np.array([th]),ex)[0]
                q+=pleat*math.sin(th*14+.6*math.sin(th*3))*smooth(.05,.9,t)
                Qs.append((math.sin(th)*q,y-.012*math.sin(th*7)*t,czz+math.cos(th)*q));Us.append((uv[0]+(uv[1]-uv[0])*s,uv[2]+(uv[3]-uv[2])*t));YY.append(y);TT.append(th%(2*math.pi))
        Qs=np.array(Qs);W_=skirtW(np.array(YY),np.array(TT));G=grid(nu,nv,False);cl.add(Qs,G,Us,W_,flip=True,C=C)
        if lining:
            ns=normals(Qs,G[:,::-1]);cl.add(Qs-ns*.004,G,np.array(Us)*0+[.25,.965],W_,C=C)
    gap=o.get('gap',.34)
    skirt(waist+.03,hemY+.05,lambda t:0,lambda t:2*math.pi,-.014,(0,1,.70,.86),nu=48,nv=12,pleat=.004)
    skirt(waist+.05,hemY,lambda t:-.10+gap*t**1.0+.12,lambda t:2*math.pi+.10-gap*t-.02,.006,(0,1,.345,.685),nu=66)
    # đai lưng
    def ring(y0,y1,ex,uv,nv=4,bulge=.004,C=(1,0,0)):
        Qs=[];Us=[];nu=44
        for jv in range(-1,nv+2):
            t=min(max(jv/nv,0),1);y=y0+(y1-y0)*t;cap=.045 if jv in(-1,nv+1) else 0
            for iu in range(nu+1):
                th=2*math.pi*iu/nu;yy=np.clip(y,waist-.05,waist+.12);t2=smooth(waist+.05,waist-.16,yy);up_=0;k_=smooth(waist+.02,waist+.10,yy);dx,dz=(tx-wx)*k_,(tz-wz)*k_
                q=ell(th,wx+(hx-wx)*t2+.018+ex+dx,wz+(hz-wz)*t2+.018+ex+dz)+bulge*math.sin(t*math.pi)-cap;Qs.append((math.sin(th)*q,y,czz+math.cos(th)*q));Us.append((uv[0]+(uv[1]-uv[0])*iu/nu,uv[2]+(uv[3]-uv[2])*t))
        Qs=np.array(Qs);w=near(np.stack([Qs[:,0]*.8,Qs[:,1],Qs[:,2]*.8],-1));cl.add(Qs,grid(nu,nv+2,True),Us,w,C=C)
    ring(waist-.03,waist+.095,.010,(0,2,.932,.872),bulge=.006)
    ring(waist+.012,waist+.052,.019,(.53,.53,.967,.968),bulge=.004,C=(1,.2,0))
    # khóa ngọc
    def blob(c,rx,ry,rz,uv,W,C,nu=16,nv=9):
        Qs=[];Us=[]
        for jv in range(nv+1):
            for iu in range(nu+1):
                a,b=2*math.pi*iu/nu,math.pi*jv/nv;Qs.append((c[0]+rx*math.sin(b)*math.sin(a),c[1]+ry*math.cos(b),c[2]+rz*math.sin(b)*math.cos(a)));Us.append(uv)
        Qs=np.array(Qs);cl.add(Qs,grid(nu,nv,True)[:,::-1],Us,one(W,Qs),C=C)
    GOLD=(.53,.9675);JADE=(.60,.9675);LEATH=(.68,.9675)
    zf=czz+ell(0.,wx,wz)+.040
    blob((0,waist+.032,zf),.030,.024,.009,GOLD,[('hips',.6),('spine',.4)],(1,1,0));blob((0,waist+.032,zf+.006),.018,.014,.008,JADE,[('hips',.6),('spine',.4)],(1,.55,0))
    # dải đai + ngọc bội
    for c,x in enumerate((.07,-.07)):
        n=16;Qs=[];Us=[];Ws=[];p0=bones[bi[f'rb{c}_0']][2];p1=bones[bi[f'rb{c}_3']][2]
        for i in range(n+1):
            t=i/n;p=p0+(p1-p0)*t*1.12+V3(0,.02*(1-t),0);wd=.013+.006*t
            for a,b in((-1,0),(-.0,.35),(1,0)):Qs.append(p+V3(a*wd,0,b*.006));Us.append((.05+.03*(a+1)+c*.2,.70+.16*t));k=min(t*3,2.999);w=np.zeros(NB);w[bi[f'rb{c}_{int(k)}']]=1;Ws.append(w)
        cl.add(np.array(Qs),grid(2,n,False),np.array(Us)*[0,0]+[.47,.9675],np.array(Ws),flip=True);cl.add(np.array(Qs)-V3(0,0,.002),grid(2,n,False),np.array(Us)*[0,0]+[.47,.9675],np.array(Ws))
    pb=bones[bi['rb0_1']][2]+V3(0,-.03,.010);blob(pb,.019,.024,.005,JADE,[('rb0_1',1)],(1,.55,0));blob(pb+V3(0,.03,0),.006,.008,.005,GOLD,[('rb0_1',1)],(1,1,0))
    # quần + giày: từ lưới chân nới ra
    for yr,padv,uvc,it in(((ankle+.17,waist-.12),.012,(.40,.9675),6),((-.1,ankle+.24),.013,LEATH,9)):
        reg=(bP[:,1]>yr[0])&(bP[:,1]<yr[1])&(abs(bP[:,0])<.3);f=bF[reg[bF].all(1)]
        if not len(f):continue
        u=np.unique(f);mp=np.full(len(bP),-1);mp[u]=np.arange(len(u));f=mp[f];Q=lap(bP[u],f,it,.5);nn=nrm(lap(normals(Q,f),f,4));Q=Q+nn*padv
        if uvc==LEATH:
            foot=Q[:,1]<ankle+.02;Q[foot,2]+=smooth(.02,.12,Q[foot,2])*.012*0;Q[:,1]=np.maximum(Q[:,1],.004)
            uv=np.stack([.80+.0*Q[:,0],.94+.055*np.clip(Q[:,1]/(ankle+.24),0,1)],-1);uv[:,0]=.72+.05*np.clip((Q[:,2]+.1)/.3,0,1)
        else:uv=np.tile(uvc,(len(Q),1))
        cl.add(Q,f,uv,bW[u])
    for s in 'lr': # cổ giày viền vàng
        k=pos(s+'_lowerLeg');an=pos(s+'_foot');y=ankle+.225;m=bP[(abs(bP[:,1]-y)<.02)&(np.sign(bP[:,0])==(1 if s=='l' else -1))];c=m.mean(0);rx=(m[:,0].max()-m[:,0].min())/2+.017;rz=(m[:,2].max()-m[:,2].min())/2+.017;Qs=[]
        for jv,(dy,e) in enumerate(((-.012,-.004),(-.010,.003),(.010,.004),(.013,-.006))):
            for iu in range(19):a=2*math.pi*iu/18;Qs.append((c[0]+math.sin(a)*(rx+e),y+dy,c[2]+math.cos(a)*(rz+e)))
        Qs=np.array(Qs);cl.add(Qs,grid(18,3,True),np.tile(GOLD,(len(Qs),1)),one([(s+'_lowerLeg',1)],Qs),C=(1,1,0))
    # quan + trâm
    if o.get('bun',1) and o.get('longHair',1) and not o.get('hairFollow'):
        c0=V3(0,top-.014,hd[2]-.036);nu=20;Qs=[]
        for (dy,r) in((-.014,.030),(-.012,.0345),(.004,.031),(.020,.034),(.034,.030),(.036,.026)):
            for iu in range(nu+1):
                a=2*math.pi*iu/nu;pk=.018*max(0,math.cos(a))**3 if dy>.01 else 0;Qs.append((c0[0]+math.sin(a)*r,c0[1]+dy+pk,c0[2]+math.cos(a)*r))
        Qs=np.array(Qs);cl.add(Qs,grid(nu,5,True),np.tile(GOLD,(len(Qs),1)),one([('head',1)],Qs),C=(1,1,0))
        blob(c0+V3(0,.022,.033),.008,.011,.005,JADE,[('head',1)],(1,.55,0));Qs=[]
        for x,r in((-.085,.0035),(.075,.003),(.088,.0008)):
            for iu in range(7):a=2*math.pi*iu/6;Qs.append((x,c0[1]+.012+math.cos(a)*r,c0[2]+math.sin(a)*r))
        Qs=np.array(Qs);cl.add(Qs,grid(6,2,True),np.tile(JADE,(len(Qs),1)),one([('head',1)],Qs),C=(1,.55,0));blob(c0+V3(-.088,.012,0),.007,.007,.007,GOLD,[('head',1)],(1,1,0))
    # giáp vai cho dòng "giáp"
    if o.get('pauldron'):
        for s,sg in(('l',1),('r',-1)):
            a=pos(s+'_upperArm')
            for q in range(3):
                nu,nv=14,5;Qs=[];Us=[]
                for jv in range(nv+1):
                    for iu in range(nu+1):
                        th=(iu/nu-.5)*2.7;ph=jv/nv;r=.090+.006*q+.012*math.sin(ph*math.pi);x=a[0]+sg*(-.045+.05*q+.075*ph);Qs.append((x,a[1]+.008+math.cos(th)*r*(1-.16*(1-ph))-.012*q+(.02*ph if jv==nv else 0),a[2]+math.sin(th)*r*1.02));Us.append((iu/nu,.875+.055*ph))
                Qs=np.array(Qs);w=one([(s+'_upperArm',.55),(s+'_shoulder',.45)],Qs);cl.add(Qs,grid(nu,nv,False),Us,w,flip=sg<0,C=(1,.8,0));cl.add(Qs-V3(0,.004,0),grid(nu,nv,False),Us,w,flip=sg>0,C=(1,.8,0))
    write(os.path.join(OUT,name+'.glb'),bones,[('skin',skin.done(),None),('face',fm.done(),faceT),('eyes',ov.done(),ovT),('hair',hair.done(),None),('cloth',cl.done(),None)])
    # atlas da
    A=Image.new('RGBA',(2048,2048),(0,0,0,0));im={x['name']:i for i,x in enumerate(j['images'])}
    def put(key,box,rs=True):
        k=[n for n in im if key in n and 'nml' not in n and '_out' not in n and 'Hair' not in n][0];A.paste(g.img(im[k]).convert('RGBA').resize((box[2],box[3]),Image.LANCZOS),(box[0],box[1]))
    put('_Face_00',(0,0,1024,1024));put('Body_00',(1024,0,1024,1024))
    for key,r in RECT.items():put(key,tuple(int(x*2048) for x in r))
    a=np.array(A);a[:1024,:,3]=255;Image.fromarray(a).save(os.path.join(OUT,o['skin']+'.webp'),quality=90,method=5)
    print(name,{k:len(x['F']) for k,x in(('skin',skin.done()),('face',fm.done()),('eyes',ov.done()),('hair',hair.done()),('cloth',cl.done()))},'bones',NB)

def hairW(t,c,NB,bi,HC,free=1.):
    n=len(t);w=np.zeros((n,NB));c0=np.floor(c).astype(int);ct=c-c0
    for i in range(n):
        s=min(t[i],3.999);k=int(s);fr=s-k;b=[(k,1.)]
        if fr<.3 and k>0:b=[(k,.5+fr/.6),(k-1,.5-fr/.6)]
        elif fr>.7 and k<3:b=[(k,1-(fr-.7)/.6),(k+1,(fr-.7)/.6)]
        f=free[i] if np.ndim(free) else free
        for cc,wt in((c0[i],1-ct[i]),(min(c0[i]+1,HC-1),ct[i])):
            for kk,bb in b:w[i,bi[f'hr{cc}_{kk}']]+=wt*bb*f
        w[i,bi['head']]+=1-f
    return w

def write(path,bones,meshes):
    buf=bytearray();bv=[];ac=[]
    def acc(a,ct,ty,mm=False,target=None):
        while len(buf)%4:buf.append(0)
        o=len(buf);buf.extend(a.tobytes());d=dict(buffer=0,byteOffset=o,byteLength=a.nbytes)
        if target:d['target']=target
        bv.append(d);x=dict(bufferView=len(bv)-1,componentType=ct,count=len(a),type=ty)
        if mm:x['min']=a.min(0).tolist();x['max']=a.max(0).tolist()
        ac.append(x);return len(ac)-1
    nodes=[];NB=len(bones)
    for i,(n,p,q) in enumerate(bones):
        nodes.append(dict(name=n,translation=(q-(bones[p][2] if p>=0 else 0)).tolist(),children=[k for k,b in enumerate(bones) if b[1]==i]))
        if not nodes[-1]['children']:del nodes[-1]['children']
    ibm=np.tile(np.eye(4),(NB,1,1));ibm[:,3,:3]=-np.array([b[2] for b in bones]);ib=acc(ibm.astype(np.float32),5126,'MAT4')
    js=dict(asset=dict(version='2.0',generator='thanh-van build.py',copyright='CC0 (VRoid sample base, Quaternius) + mesh tự dựng'),scene=0,scenes=[dict(nodes=[0])],skins=[dict(joints=list(range(NB)),inverseBindMatrices=ib,skeleton=0)],meshes=[],materials=[])
    for n,m,T in meshes:
        W=m['W'].copy();J=np.argsort(-W,1)[:,:4];w=np.take_along_axis(W,J,1);w/=np.maximum(w.sum(1,keepdims=True),1e-9);wi=np.round(w*255).astype(int);wi[:,0]+=255-wi.sum(1);J=np.where(wi==0,0,J)
        wide=len(m['P'])>65535
        a=dict(POSITION=acc(m['P'].astype(np.float32),5126,'VEC3',True,34962),NORMAL=acc(m['N'].astype(np.float32),5126,'VEC3',target=34962),TEXCOORD_0=acc(m['U'].astype(np.float32),5126,'VEC2',target=34962),JOINTS_0=acc(J.astype(np.uint8),5121,'VEC4',target=34962),WEIGHTS_0=acc(wi.astype(np.uint8),5121,'VEC4',target=34962))
        ac[-1]['normalized']=True
        C=np.c_[np.round(m['C']*255),np.full(len(m['C']),255)].astype(np.uint8);a['COLOR_0']=acc(C,5121,'VEC4',target=34962);ac[-1]['normalized']=True
        F=m['F'];ar=np.linalg.norm(np.cross(m['P'][F[:,1]]-m['P'][F[:,0]],m['P'][F[:,2]]-m['P'][F[:,0]]),axis=1);F=F[ar>1e-10]
        pr=dict(attributes=a,indices=acc(F.astype(np.uint32 if wide else np.uint16).ravel(),5125 if wide else 5123,'SCALAR',target=34963),material=len(js['materials']))
        if T:pr['targets']=[dict(POSITION=acc(t.astype(np.float32),5126,'VEC3',True)) for t in T]
        js['materials'].append(dict(name=n));js['meshes'].append(dict(name=n,primitives=[pr],**({'extras':{'targetNames':['blink','a','angry','joy','sad']}} if T else {})))
        nodes.append(dict(name='m_'+n,mesh=len(js['meshes'])-1,skin=0));js['scenes'][0]['nodes'].append(len(nodes)-1)
    js.update(nodes=nodes,accessors=ac,bufferViews=bv,buffers=[dict(byteLength=len(buf))])
    s=json.dumps(js,separators=(',',':')).encode();s+=b' '*(-len(s)%4);buf+=b'\0'*(-len(buf)%4)
    open(path,'wb').write(struct.pack('<4sII',b'glTF',2,28+len(s)+len(buf))+struct.pack('<I4s',len(s),b'JSON')+s+struct.pack('<I4s',len(buf),b'BIN\0')+bytes(buf))

if __name__=='__main__':
    os.makedirs(OUT,exist_ok=True)
    M,FM='HairSample_Male.vrm','Sendagaya_Shino.vrm'
    cfg=dict(hero=(M,dict(skin='skin_m',ahoge=1.80)),
        elder=(M,dict(skin='skin_m',ahoge=1.80,beard=1,seed=3,sleeve=.22,hairLen=.7)),
        guard=(M,dict(skin='skin_m',ahoge=1.80,bracer=1,hairLen=.46,seed=5,hem=.36,flare=.12)),
        boss=(M,dict(skin='skin_m',ahoge=1.80,bracer=1,pauldron=1,hairLen=.8,seed=11,flare=.18,bun=0)),
        lady=(FM,dict(skin='skin_f',hairFollow=1,hairLen=.5,dropHair02=1,sm=16,vneck=1.235,innerV=1.31,flare=.17,sleeve=.19)))
    only=sys.argv[3:] or cfg
    for k in only:build(k,*cfg[k])
