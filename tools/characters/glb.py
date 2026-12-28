import json,struct,io,numpy as np
CT={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32}
NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
class GLB:
    def __init__(s,f):
        b=open(f,'rb').read();n=struct.unpack('<I',b[12:16])[0];s.j=json.loads(b[20:20+n]);s.bin=b[28+n:]
        s.parent={c:i for i,nd in enumerate(s.j['nodes']) for c in nd.get('children',[])}
        s.name={nd.get('name',str(i)):i for i,nd in enumerate(s.j['nodes'])}
    def acc(s,i,raw=False):
        a=s.j['accessors'][i];c=NC[a['type']];dt=np.dtype(CT[a['componentType']]);n=a['count']
        if 'bufferView' in a:
            bv=s.j['bufferViews'][a['bufferView']];o=bv.get('byteOffset',0)+a.get('byteOffset',0);st=bv.get('byteStride',0) or dt.itemsize*c
            if st==dt.itemsize*c: r=np.frombuffer(s.bin,dt,n*c,o).reshape(n,c).copy()
            else:
                raw_=np.frombuffer(s.bin,np.uint8,st*(n-1)+dt.itemsize*c,o);r=np.stack([np.frombuffer(raw_[k*st:k*st+dt.itemsize*c].tobytes(),dt) for k in range(n)])
        else: r=np.zeros((n,c),dt)
        if 'sparse' in a:
            sp=a['sparse'];ib=s.j['bufferViews'][sp['indices']['bufferView']];ix=np.frombuffer(s.bin,CT[sp['indices']['componentType']],sp['count'],ib.get('byteOffset',0)+sp['indices'].get('byteOffset',0))
            vb=s.j['bufferViews'][sp['values']['bufferView']];r[ix]=np.frombuffer(s.bin,dt,sp['count']*c,vb.get('byteOffset',0)+sp['values'].get('byteOffset',0)).reshape(-1,c)
        if a.get('normalized') and not raw: r=r.astype(np.float32)/np.iinfo(dt).max
        return r
    def img(s,i):
        from PIL import Image
        bv=s.j['bufferViews'][s.j['images'][i]['bufferView']];o=bv.get('byteOffset',0);return Image.open(io.BytesIO(s.bin[o:o+bv['byteLength']]))
    def local(s,i):
        nd=s.j['nodes'][i]
        if 'matrix' in nd: return np.array(nd['matrix'],float).reshape(4,4).T
        m=np.eye(4);m[:3,:3]=q2m(nd.get('rotation',[0,0,0,1]))*np.array(nd.get('scale',[1,1,1]));m[:3,3]=nd.get('translation',[0,0,0]);return m
    def world(s,i):
        m=s.local(i)
        while i in s.parent: i=s.parent[i];m=s.local(i)@m
        return m
def q2m(q):
    x,y,z,w=q;return np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])
