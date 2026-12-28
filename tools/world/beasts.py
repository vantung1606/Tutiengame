"""Sói U Trúc (từ Wolf CC0 của Quaternius: chia mịn, thêm bờm/lông, vân phát sáng) + tượng nghê đá (SDF).  python3 beasts.py <Wolf.glb> <out>"""
import sys,json,struct,math,numpy as np
sys.path.insert(0,'../characters')
from glb import GLB
from scipy.sparse import coo_matrix
SRC,OUT=sys.argv[1],sys.argv[2];rng=np.random.default_rng(2)
nz=lambda v:v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-9)
def norms(P,F):
    n=np.zeros_like(P);fn=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]])
    for k in range(3):np.add.at(n,F[:,k],fn)
    return nz(n)
def adj(P,F):
    e=np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]);e=np.concatenate([e,e[:,::-1]]);A=coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),shape=(len(P),)*2).tocsr();A.data[:]=1;d=np.asarray(A.sum(1)).ravel()[:,None];d[d==0]=1;return A,d
def sub(P,W,C,F):
    E={};Pn=list(P);Wn=list(W);Cn=list(C)
    def mid(a,b):
        k=(min(a,b),max(a,b))
        if k not in E:E[k]=len(Pn);Pn.append((P[a]+P[b])/2);Wn.append((W[a]+W[b])/2);Cn.append((C[a]+C[b])/2)
        return E[k]
    G=[]
    for a,b,c in F:x,y,z=mid(a,b),mid(b,c),mid(c,a);G+=[(a,x,z),(x,b,y),(z,y,c),(x,y,z)]
    return np.array(Pn),np.array(Wn),np.array(Cn),np.array(G)
def replace(g,P,N,C,W,F,path,keep=None):
    """thay mesh trong GLB, giữ nguyên xương + hoạt ảnh"""
    j=json.loads(json.dumps(g.j));mi=0;sk=[n for n in j['nodes'] if 'mesh' in n][0]
    if keep:j['animations']=[a for a in j['animations'] if a['name'] in keep]
    old=j['accessors'];used=set([j['skins'][0]['inverseBindMatrices']]);[used.update((s['input'],s['output'])) for a in j['animations'] for s in a['samplers']]
    buf=bytearray();bv=[];ac=[];mp={}
    def put(a,ct,ty,norm=False):
        while len(buf)%4:buf.append(0)
        bv.append(dict(buffer=0,byteOffset=len(buf),byteLength=a.nbytes));buf.extend(a.tobytes());x=dict(bufferView=len(bv)-1,componentType=ct,count=len(a),type=ty)
        if norm:x['normalized']=True
        if ty in('VEC3','SCALAR') and ct==5126:x['min']=np.atleast_1d(a.min(0)).tolist();x['max']=np.atleast_1d(a.max(0)).tolist()
        ac.append(x);return len(ac)-1
    for i in sorted(used):
        a=g.acc(i,raw=True);mp[i]=put(a,old[i]['componentType'],old[i]['type'],old[i].get('normalized',False))
    j['skins'][0]['inverseBindMatrices']=mp[j['skins'][0]['inverseBindMatrices']]
    for a in j['animations']:
        for s in a['samplers']:s['input']=mp[s['input']];s['output']=mp[s['output']]
    J=np.argsort(-W,1)[:,:4];w=np.take_along_axis(W,J,1);w/=w.sum(1,keepdims=True);wi=np.round(w*255).astype(int);wi[:,0]+=255-wi.sum(1)
    at=dict(POSITION=put(P.astype('<f4'),5126,'VEC3'),NORMAL=put(N.astype('<f4'),5126,'VEC3'),COLOR_0=put((np.clip(C,0,1)*255).astype(np.uint8),5121,'VEC4',True),JOINTS_0=put(J.astype(np.uint8),5121,'VEC4'),WEIGHTS_0=put(wi.astype(np.uint8),5121,'VEC4',True))
    j['meshes']=[dict(name='beast',primitives=[dict(attributes=at,indices=put(F.astype('<u2').ravel(),5123,'SCALAR'),material=0)])];j['materials']=[dict(name='beast')]
    for n in j['nodes']:
        if 'mesh' in n:n['mesh']=0
    for k in('images','textures','samplers'):j.pop(k,None)
    j['accessors']=ac;j['bufferViews']=bv;j['buffers']=[dict(byteLength=len(buf))];buf+=b'\0'*(-len(buf)%4);s=json.dumps(j,separators=(',',':')).encode();s+=b' '*(-len(s)%4)
    open(path,'wb').write(struct.pack('<4sII',b'glTF',2,28+len(s)+len(buf))+struct.pack('<I4s',len(s),b'JSON')+s+struct.pack('<I4s',len(buf),b'BIN\0')+bytes(buf));print(path,len(P),len(F))
g=GLB(SRC);j=g.j;m=j['meshes'][0];nj=len(j['skins'][0]['joints']);Ps=[];Fs=[];Ws=[];Ks=[];n=0
for k,p in enumerate(m['primitives']):
    a=p['attributes'];P=g.acc(a['POSITION']).astype(float);J=g.acc(a['JOINTS_0']);W=g.acc(a['WEIGHTS_0']).astype(float);D=np.zeros((len(P),nj))
    for q in range(4):np.add.at(D,(np.arange(len(P)),J[:,q]),W[:,q])
    Ps.append(P);Ws.append(D);Fs.append(g.acc(p['indices']).reshape(-1,3).astype(int)+n);Ks.append(np.full(len(P),k));n+=len(P)
P,W,F,K=map(np.concatenate,(Ps,Ws,Fs,Ks))
mesh_m=g.world([i for i,x in enumerate(j['nodes']) if 'mesh' in x][0]);jn=[g.j['nodes'][i]['name'] for i in j['skins'][0]['joints']];print(jn);ib=g.acc(j['skins'][0]['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1);jp=np.array([np.linalg.inv(x)[:3,3] for x in ib])
print('bbox',P.min(0),P.max(0));print({a:b.round(2).tolist() for a,b in zip(jn,jp)})
_,ix,inv=np.unique(np.round(P,5),axis=0,return_index=True,return_inverse=True);inv=inv.ravel();P0=P[ix];W0=W[ix];K0=np.zeros(len(ix));np.maximum.at(K0,inv,K);F0=inv[F];F0=F0[(F0[:,0]!=F0[:,1])&(F0[:,1]!=F0[:,2])&(F0[:,0]!=F0[:,2])]
np.savez('/tmp/wolf.npz',P=P0,W=W0,K=K0,F=F0,jp=jp)
C0=np.zeros((len(P0),4));C0[:,:3]=np.array([[.30,.34,.38],[.62,.68,.68],[.05,.05,.05],[.08,.08,.09]])[K0.astype(int)]
P1,W1,C1,F1=sub(P0,W0,C0,F0);A,d=adj(P1,F1)
for l in(.5,-.52,.5,-.52,.45):P1=P1+l*(A@P1/d-P1)
W1=.5*W1+.5*(A@W1/d);C1[:,:3]=.5*C1[:,:3]+.5*(A@C1[:,:3]/d)
S=(P1.max(0)-P1.min(0));up=int(np.argsort(S)[1]);fw=int(np.argmax(S));sd=3-up-fw;print('axes up',up,'fwd',fw,'side',sd,S)
N=norms(P1,F1);Y=(P1[:,up]-P1[:,up].min())/S[up]
back=np.clip(N[:,up],0,1)**1.2;C1[:,:3]*=(1-.45*back*(Y>.45))[:,None]
# lông: chùm gai ngắn mọc theo lưng, cổ, đuôi
hp=jp[[i for i,x in enumerate(jn) if 'Head' in x][0]];sg=np.sign(hp[fw]-P1[:,fw].mean());ZZ=(P1[:,fw]*sg);zh=hp[fw]*sg;lo=ZZ.min();rel=(ZZ-lo)/(zh-lo)
TP=[P1];TN=[N];TC=[C1];TW=[W1];TF=[F1];cnt=len(P1)
cand=np.where((N[:,up]>.05)&(Y>.42)&(rel<1.0)|((rel>.72)&(rel<1.0)&(Y>.45))|(rel<.18)&(Y>.35))[0];dirb=np.zeros(3);dirb[fw]=-sg
L0=S[fw]
for v in cand[rng.permutation(len(cand))[:420]]:
    nr=N[v];mane=np.exp(-((rel[v]-.88)/.13)**2);tail=1. if rel[v]<.18 else 0;l=L0*(.030+.055*mane+.035*tail)*(.7+.6*rng.random());dr=nz(nr*(.55+.5*mane)+dirb*1.0+rng.normal(0,.12,3));sidev=nz(np.cross(dr,nr));w=l*.26
    b=P1[v]-nr*L0*.006;pts=np.array([b-sidev*w,b+sidev*w,b+nr*w*.7,b+dr*l*.55-sidev*w*.62+nr*w*.2,b+dr*l*.55+sidev*w*.62+nr*w*.2,b+dr*l*.55+nr*w*.75,b+dr*l+nr*0])
    f=np.array([(0,2,5),(0,5,3),(2,1,4),(2,4,5),(3,5,6),(5,4,6),(1,0,3),(1,3,4),(4,3,6)])+cnt;c=np.tile(C1[v],(7,1));c[3:,:3]*=1.25;c[6,:3]=c[6,:3]*.4+np.array([.35,.75,.62])*.75;c[6,3]=.35
    TP.append(pts);TN.append(np.tile(nr,(7,1)));TC.append(c);TW.append(np.tile(W1[v],(7,1)));TF.append(f);cnt+=7
P2,N2,C2,W2,F2=map(np.concatenate,(TP,TN,TC,TW,TF))
# vân sáng + mắt
eye=K0==2;ec=P0[eye];from scipy.spatial import cKDTree;t=cKDTree(ec);dd,_=t.query(P1);e=dd<L0*.012;C2[:len(P1)][e]=[.45,1.,.75,1.]
str_=(np.abs(np.sin(rel*21+Y*3))<.13)&(rel>.25)&(rel<.8)&(np.abs(N[:,sd])>.55)&(Y>.45);C2[:len(P1)][str_]=[.25,.95,.70,.75]
# mesh local -> giữ nguyên hệ gốc
replace(g,P2,N2,C2,W2,F2,OUT+'/wolf.glb',keep=['Attack','Death','Gallop','Idle_HitReact_Left','Walk','Idle','Idle_2'])
# ───── nghê đá ─────
from skimage.measure import marching_cubes;import fast_simplification,trimesh
def sm(a,b,k):h=np.clip(.5+.5*(b-a)/k,0,1);return b*(1-h)+a*h-k*h*(1-h)
n=112;ax=np.linspace(-1.05,1.05,n);X,Yy,Z=np.meshgrid(ax*.8,ax*1.15+1.0,ax*.95,indexing='ij');Xa=abs(X)
def el(c,r,x=None):x=Xa if x is None else x;q=np.sqrt(((x-c[0])/r[0])**2+((Yy-c[1])/r[1])**2+((Z-c[2])/r[2])**2);return (q-1)*min(r)
def cap(a,b,ra,rb,x=None):
    x=Xa if x is None else x;a=np.array(a);b=np.array(b);ba=b-a;t=np.clip(((x-a[0])*ba[0]+(Yy-a[1])*ba[1]+(Z-a[2])*ba[2])/(ba@ba),0,1);return np.sqrt((x-a[0]-ba[0]*t)**2+(Yy-a[1]-ba[1]*t)**2+(Z-a[2]-ba[2]*t)**2)-(ra+(rb-ra)*t)
D=el((0,.62,-.30),(.36,.40,.44));D=sm(D,cap((0,.62,-.25),(0,1.15,.12),.34,.30),.16);D=sm(D,el((0,1.10,.22),(.33,.30,.26)),.12)
D=sm(D,cap((.20,1.0,.26),(.22,.28,.44),.13,.10),.07);D=sm(D,el((.22,.20,.52),(.15,.11,.19)),.05);D=sm(D,el((.33,.38,-.22),(.17,.28,.33)),.08);D=sm(D,el((.30,.19,.14),(.13,.10,.22)),.05)
H=el((0,1.55,.30),(.31,.29,.31));H=sm(H,el((0,1.46,.58),(.21,.15,.18)),.08);H=sm(H,el((0,1.36,.52),(.17,.09,.17)),.04);H=np.maximum(H,-el((0,1.405,.70),(.17,.032,.20)));H=sm(H,el((0,1.56,.72),(.09,.055,.06)),.04);H=sm(H,el((.15,1.66,.53),(.085,.06,.09)),.03);H=np.minimum(H,el((.135,1.60,.60),(.052,.05,.05)));H=sm(H,cap((.22,1.76,.20),(.36,1.86,.10),.08,.03),.04);D=sm(D,H,.07)
for i in range(13):
    for k in range(3):
        a=.55+i/12*2.05;R=.34+.055*k;c=(math.sin(a)*R*.95,1.52+math.cos(a)*R*.95-.05*k,.16-.15*k)
        if c[0]<-.02:continue
        D=sm(D,np.sqrt((Xa-c[0])**2+(Yy-c[1])**2+(Z-c[2])**2)-.088,.022)
for i in range(6):D=sm(D,cap((0,.55+.13*i,-.70-.02*math.sin(i)),(.10*(i%2),.70+.12*i,-.74),.09,.05),.04)
D=np.minimum(D,cap((-.30,.98,.42),(.30,.98,.42),.035,.035,X) if 0 else D);D=np.minimum(D,np.sqrt((X-.24)**2+(Yy-.20)**2+(Z-.62)**2)-.17)
bx=np.maximum(np.maximum(abs(X)-.60,abs(Z-.02)-.80),np.maximum(-Yy-.12,Yy-.10));D=np.minimum(D,bx)
v,f,_,_=marching_cubes(D,0);sc=np.array([ax[1]-ax[0]]*3)*[.8,1.15,.95];v=v*sc+[ax[0]*.8,ax[0]*1.15+1.0,ax[0]*.95];v,f=fast_simplification.simplify(v.astype(np.float32),f[:,::-1].astype(np.int64),target_count=6500);v=np.asarray(v,float);f=np.asarray(f)
t=trimesh.Trimesh(v,f,process=True);t.fix_normals();v,f=np.asarray(t.vertices),np.asarray(t.faces);nn=np.asarray(t.vertex_normals)
A,d=adj(v,f);cur=((A@v/d-v)*nn).sum(1);cur=cur/np.abs(cur).max();cv=np.clip(.86-cur*2.6-.18*np.clip(-nn[:,1],0,1),.45,1.1);v[:,1]+=.12
b=v.astype('<f4').tobytes()+(nn*127).astype(np.int8).tobytes()+(np.clip(cv/1.1,0,1)*255).astype(np.uint8).tobytes();b+=b'\0'*(-len(b)%2);open(OUT+'/lion.bin','wb').write(struct.pack('<II',len(v),len(f)*3)+b+f.astype('<u2').tobytes());print('lion',len(v),len(f))
