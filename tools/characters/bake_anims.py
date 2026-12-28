"""Chuyển clip Quaternius UAL1/UAL2 (CC0) sang bộ xương nhân vật -> anims.bin (quat int16) + anims.json"""
import sys,json,numpy as np
from glb import GLB,q2m
SRC,OUT=sys.argv[1],sys.argv[2]
MAP=[('hips','pelvis'),('spine','spine_01'),('chest','spine_02'),('upperChest','spine_03'),('neck','neck_01'),('head','Head')]
for s in 'lr':MAP+=[(f'{s}_shoulder',f'clavicle_{s}'),(f'{s}_upperArm',f'upperarm_{s}'),(f'{s}_lowerArm',f'lowerarm_{s}'),(f'{s}_hand',f'hand_{s}'),(f'{s}_upperLeg',f'thigh_{s}'),(f'{s}_lowerLeg',f'calf_{s}'),(f'{s}_foot',f'foot_{s}'),(f'{s}_toes',f'ball_{s}')]
PAR={'hips':None,'spine':'hips','chest':'spine','upperChest':'chest','neck':'upperChest','head':'neck'}
for s in 'lr':PAR.update({f'{s}_shoulder':'upperChest',f'{s}_upperArm':f'{s}_shoulder',f'{s}_lowerArm':f'{s}_upperArm',f'{s}_hand':f'{s}_lowerArm',f'{s}_upperLeg':'hips',f'{s}_lowerLeg':f'{s}_upperLeg',f'{s}_foot':f'{s}_lowerLeg',f'{s}_toes':f'{s}_foot'})
PICK={'UAL1':'Idle_Loop Walk_Loop Walk_Formal_Loop Jog_Fwd_Loop Sprint_Loop Roll Hit_Chest Hit_Head Death01 Idle_Talking_Loop Sword_Idle Sword_Attack Punch_Cross Punch_Jab Spell_Simple_Shoot Spell_Simple_Idle_Loop Interact PickUp_Table Fixing_Kneeling Jump_Loop'.split(),
'UAL2':'NinjaJump_Start NinjaJump_Idle_Loop NinjaJump_Land Hit_Knockback Idle_FoldArms_Loop Sword_Regular_A Sword_Regular_A_Rec Sword_Regular_B Sword_Regular_B_Rec Sword_Regular_C Sword_Dash_RM Sword_Block Melee_Hook LayToIdle Yes Zombie_Walk_Fwd_Loop Zombie_Scratch Zombie_Idle_Loop Idle_No_Loop Chest_Open'.split()}
def m2q(m):
    t=np.trace(m)
    if t>0:s=np.sqrt(t+1)*2;q=[(m[2,1]-m[1,2])/s,(m[0,2]-m[2,0])/s,(m[1,0]-m[0,1])/s,s/4]
    else:
        i=int(np.argmax(np.diag(m)));j,k=(i+1)%3,(i+2)%3;s=np.sqrt(max(1e-9,1+m[i,i]-m[j,j]-m[k,k]))*2;q=[0]*4;q[i]=s/4;q[j]=(m[j,i]+m[i,j])/s;q[k]=(m[k,i]+m[i,k])/s;q[3]=(m[k,j]-m[j,k])/s
    return np.array(q)/np.linalg.norm(q)
FPS=30;meta=[];blob=bytearray();names=[a for a,_ in MAP]
for lib,clips in PICK.items():
    g=GLB(f'{SRC}/{lib}.glb');J=g.j;order=[];st=[g.name['Armature']] if 'Armature' in g.name else J['scenes'][0]['nodes'][:]
    while st:i=st.pop();order.append(i);st+=J['nodes'][i].get('children',[])
    rest={i:(np.array(J['nodes'][i].get('translation',[0,0,0]),float),np.array(J['nodes'][i].get('rotation',[0,0,0,1]),float),np.array(J['nodes'][i].get('scale',[1,1,1]),float)) for i in order}
    def pose(an,t):
        L={i:list(v) for i,v in rest.items()}
        for c in an['channels']:
            i=c['target'].get('node');p=c['target']['path']
            if i not in L or p not in('translation','rotation'):continue
            s=an['_s'][c['sampler']];T,V=s;k=np.searchsorted(T,t)
            if k<=0:v=V[0]
            elif k>=len(T):v=V[-1]
            else:
                a=(t-T[k-1])/(T[k]-T[k-1]);u,w=V[k-1],V[k]
                if p=='rotation' and u@w<0:w=-w
                v=u+(w-u)*a
            if p=='rotation':v=v/np.linalg.norm(v);L[i][1]=v
            else:L[i][0]=v
        G={}
        for i in order:
            m=np.eye(4);m[:3,:3]=q2m(L[i][1])*L[i][2];m[:3,3]=L[i][0];p=g.parent.get(i);G[i]=(G[p]@m) if p in G else m
        return G
    A={a['name']:a for a in J['animations']}
    for a in A.values():a['_s']=[(g.acc(s['input']).ravel(),g.acc(s['output']).astype(float)) for s in a['samplers']]
    T=pose(A['A_TPose'],0);rot=lambda M:M[:3,:3]/np.linalg.norm(M[:3,:3],axis=0)
    TR={b:rot(T[g.name[s]]) for b,s in MAP};pT=T[g.name['pelvis']][:3,3];rT=T[g.name['root']][:3,3];sc=1.008/pT[1]
    for cn in clips:
        a=A[cn];dur=max(s[0][-1] for s in a['_s']);n=max(2,int(round(dur*FPS))+1);Q=np.zeros((n,len(MAP),4));H=np.zeros((n,3));pr=None
        for f in range(n):
            G=pose(a,dur*f/(n-1));D={b:rot(G[g.name[s]])@TR[b].T for b,s in MAP}
            for k,(b,_) in enumerate(MAP):Q[f,k]=m2q(D[PAR[b]].T@D[b] if PAR[b] else D[b])
            H[f]=(G[g.name['pelvis']][:3,3]-G[g.name['root']][:3,3]-(pT-rT))*sc
        for f in range(1,n):s=np.sign((Q[f]*Q[f-1]).sum(-1,keepdims=True));s[s==0]=1;Q[f]*=s
        meta.append(dict(n=cn,d=round(float(dur),4),f=n,o=len(blob)));blob+=np.round(Q*32767).astype('<i2').tobytes()+np.round(H*8192).astype('<i2').tobytes()
        blob+=b'\0'*(-len(blob)%4)
json.dump(dict(bones=names,clips=meta),open(OUT+'/anims.json','w'),separators=(',',':'));open(OUT+'/anims.bin','wb').write(blob);print(len(blob),len(meta))
