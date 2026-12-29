"""Dựng các kiểu tóc rời để thay cho nhân vật: python3 hairs.py <thư mục vrm> <thư mục ra>. Chạy tiếp node hairs.mjs <thư mục ra>."""
import sys,os
src=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'build.py')).read()
cut="    # ===== Y PHỤC ====="
assert cut in src
src=src.replace(cut,"    if o.get('hairOnly'):write(os.path.join(OUT,name+'.glb'),bones,[('hair',hair.done(),None)]);print(name,len(hair.done()['F']));return\n"+cut,1)
# đuôi ngựa buộc cao: lọn vuốt ngược về nút buộc rồi đổ theo chuỗi xương giữa
src=src.replace("    if o.get('longHair',1):\n        L=o.get('hairLen',.62)\n        for c in range(HC):","    if o.get('longHair',1) or o.get('tail'):\n        L=o.get('hairLen',.62)\n        for c in range(HC):",1)
tail="""    if o.get('tail'):
        L=o.get('hairLen',.62);c0=V3(0,top-o.get('tailY',.05),hd[2]-.088)
        for i in range(16):
            a=(i/15-.5)*5.0;n=9;t=np.linspace(0,1,n);r=.100-.086*t**1.3
            pth=np.stack([np.sin(a)*r*.93,top-.095+(c0[1]-top+.095)*np.sin(t*1.5),hd[2]-.012-.074*t-np.cos(a)*r],-1);outn=np.stack([np.sin(a)+0*t,.6+t*.5,-np.cos(a)+0*t],-1)
            strand(pth,.021,.006,nrm(outn),one([('head',1)],pth),taper=.98)
        for i in range(22):
            a=2*math.pi*i/22;q=(i%3)/3;n=14;t=np.linspace(0,1,n);w=.008+.034*np.sin(np.minimum(t*2.2,1.57))*(1-.35*t)
            y=c0[1]+.035*np.sin(np.minimum(t*9,3.14))-(L*(1.05-.2*q)+.1)*t**1.15
            pth=np.stack([np.cos(a)*w+.012*np.sin(t*5+i),y,c0[2]-.05*np.sin(np.minimum(t*4,1.57))-np.sin(a)*w*.8+.03*t],-1);outn=np.stack([np.cos(a)+0*t,0*t,-np.sin(a)+0*t],-1)
            tt=np.clip((hd[1]+.05-y)/L,0,1)*4;c=np.clip(2+np.cos(a)*.5+0*t,0,HC-1.001);strand(pth,.019,.009,nrm(outn+V3(0,0,-.2)),hairW(tt,c,NB,bi,HC,free=smooth(.0,.8,tt)))
    if o.get('vuot'):
        C0=V3(0,hd[1]+.085,hd[2]+.004);E=V3(0,math.sin(1.25),-math.cos(1.25));R3=V3(.101,.140,.117)
        for lay,(ns,dr) in enumerate(((64,.0015),(52,.0035))):
            for i in range(ns):
                a=-math.pi+2*math.pi*(i+.5*(lay%2))/ns;el=.60*math.exp(-(a/.95)**4)+.02*math.exp(-((abs(a)-1.45)/.5)**2)-.38*float(smooth(1.6,2.5,abs(a)))+rng.normal(0,.02)+lay*.10
                d0=V3(math.sin(a)*math.cos(el),math.sin(el),math.cos(a)*math.cos(el));n=13;t=np.linspace(0,1,n);om=math.acos(np.clip(d0@E,-1,1));D_=(np.sin((1-t)*om)[:,None]*d0+np.sin(t*om)[:,None]*E)/math.sin(om)
                pth=C0+D_*(R3+dr+.004*np.sin(t*3.14)[:,None]);strand(pth,.0125,.0035,nrm(D_/R3),one([('head',1)],pth),taper=.97)
    if o.get('buns'):
        for sg in(1,-1):
            c0=V3(sg*o['buns'],top-.035,hd[2]-.03)
            for i in range(11):
                a=2*math.pi*i/11;n=9;t=np.linspace(0,1,n);r=.004+.034*np.sin(t*math.pi)**.8
                pth=np.stack([c0[0]+np.cos(a+t*1.6)*r+sg*t*.02,c0[1]-.012+t*.07,c0[2]-np.sin(a+t*1.6)*r],-1);outn=np.stack([np.cos(a+t*1.6),0*t,-np.sin(a+t*1.6)],-1);strand(pth,.016,.008,outn,one([('head',1)],pth),taper=.95)
    if o.get('braids'):
        L=o['braids']
        for sg in(1,-1):
            for i in range(3):
                n=26;t=np.linspace(0,1,n);y=hd[1]+.02-L*t;ph=t*L*46+i*2.094;r=.013*(1-.55*t)
                pth=np.stack([sg*(.098+.012*t)+np.cos(ph)*r,y,hd[2]+.02+.03*smooth(0,.5,t)+np.sin(ph*2)*r*.6],-1);tt=np.clip((hd[1]+.05-y)/.6,0,1)*4;c=np.full(n,0 if sg<0 else HC-1.001);strand(pth,.013,.009,np.tile(V3(sg*.5,0,.8),(n,1)),hairW(tt,c,NB,bi,HC,free=smooth(.6,1.6,tt)),taper=.97)
"""
src=src.replace("    if o.get('beard'):",tail+"    if o.get('beard'):",1)
src=src.replace("for b in prims('Hair',lambda m:","for b in prims('Hair',lambda m:not o.get('noFront') and ",1).replace("P_[:,1].max())\n    for b in prims('Body'","P_[:,1].max())\n    if o.get('noFront'):top=hd[1]+.262\n    for b in prims('Body'",1)
exec(compile(src.split("if __name__=='__main__':")[0],'build','exec'))
os.makedirs(OUT,exist_ok=True)
M='HairSample_Male.vrm';b=dict(skin='x',hairOnly=1);S=dict(b,ahoge=1.80)
cfg=dict(h_vuot=(M,dict(b,longHair=1,noFront=1,vuot=1,sideLocks=1,seed=9)),h_bui=(M,dict(S,longHair=1)),h_dui=('HairSample_Female.vrm',dict(b,hairFollow=1,hairLen=.5,buns=.055)),h_bim=('Vita.vrm',dict(b,hairFollow=1,hairLen=.5,braids=.5)),h_duoi=(M,dict(S,longHair=0,hairLen=.6,tail=1,seed=21)),h_xoa=(M,dict(S,longHair=1,bun=0,hairLen=.75,seed=4)),h_ngan=(M,dict(b,longHair=0)),
 h_fumi=('Sakurada_Fumiriya.vrm',dict(b,hairFollow=1,hairLen=.5)),h_shibu=('Sendagaya_Shibu.vrm',dict(b,hairFollow=1,hairLen=.5)),h_nu=('HairSample_Female.vrm',dict(b,hairFollow=1,hairLen=.5)),
 h_vic=('Victoria_Rubin.vrm',dict(b,hairFollow=1,hairLen=.55)),h_vita=('Vita.vrm',dict(b,hairFollow=1,hairLen=.5)),h_vivi=('Vivi.vrm',dict(b,hairFollow=1,hairLen=.5)),h_shino=('Sendagaya_Shino.vrm',dict(b,hairFollow=1,hairLen=.5)))
if __name__=='__main__':
    for k in sys.argv[3:] or cfg:
        try:build(k,*cfg[k])
        except Exception as e:import traceback;traceback.print_exc();print('LOI',k,e)
