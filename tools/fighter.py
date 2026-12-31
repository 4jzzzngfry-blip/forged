"""Собирает бойца для Арены из данных MakeHuman (CC0, npm-пакет ara3d-data).
Запуск: python3 tools/fighter.py <папка assets пакета> arena/public"""
import sys,gzip,json,struct,numpy as np
A=sys.argv[1].rstrip('/')+'/'
T={'Uint32Array':'<u4','Float32Array':'<f4','Uint16Array':'<u2','Int16Array':'<i2','Uint8Array':'u1','Int32Array':'<i4','Int8Array':'i1'}
def load(f):
    b=gzip.decompress(open(A+f,'rb').read()); n=struct.unpack('<I',b[4:8])[0]; h=json.loads(b[8:8+n]); o=8+n
    o+=-o%4
    return h['meta'],{a['name']:np.frombuffer(b,T[a['type']],a['length'],o+a['offset']) for a in h['arrays']}
from PIL import Image
OUT=sys.argv[2].rstrip('/')+'/'
bm,b=load('base.pack'); tm,t=load('targets.pack')
V=b['positions'].reshape(-1,3).astype(float).copy()
def tgt(name,k):
    s,n,sc=tm['targets'][name]; idx=np.cumsum(t['idx'][s:s+n].astype(np.int64))
    d=np.stack([(t[c+'lo'][s:s+n].astype(int)|(t[c+'hi'][s:s+n].astype(int)<<8)).astype(np.int16).astype(np.int64) for c in 'xyz'],1); d=np.cumsum(d,0)*sc; np.add.at(V,idx,d*k)
P='macrodetails/'
tgt(P+'caucasian-male-young',.5); tgt(P+'african-male-young',.5)
tgt(P+'universal-male-young-maxmuscle-averageweight',.8); tgt(P+'universal-male-young-averagemuscle-averageweight',.2)
tgt(P+'proportions/male-young-maxmuscle-averageweight-idealproportions',.55); tgt('head/head-square',.35); tgt('chin/chin-width-incr',.3)
# --- кости
bones=bm['bones']; by={x['name']:x for x in bones}
KEEP=['root','spine04','spine02','neck01','head']+[f'{n}.{s}' for s in 'LR' for n in ('clavicle','upperarm01','lowerarm01','lowerarm02','wrist','upperleg01','lowerleg01','foot')]
def up(n):
    while n not in KEEP: n=by[n]['parent']
    return n
J=lambda k: V[bm['joints'][k]].mean(0)
order=[]
def add(n):
    if n in order: return
    p=by[n]['parent']
    if p: add(up(p))
    order.append(n)
for n in KEEP: add(n)
mp=np.array([order.index(up(x['name'])) for x in bones])
N=len(V); W=np.zeros((N,len(order)))
own=np.repeat(np.arange(N),np.diff(b['wOff'])); np.add.at(W,(own,mp[b['wBone']]),b['wVal'])
W/=np.maximum(W.sum(1,keepdims=True),1e-9)
skel=[{'n':n,'p':order.index(up(by[n]['parent'])) if by[n]['parent'] else -1,'h':(J(by[n]['head'])).tolist()} for n in order]
B=lambda s:order.index(s)
fv=b['faceVerts'].reshape(-1,4); fu=b['faceUVs'].reshape(-1,4); uv=b['uvs'].reshape(-1,2)
def normals(P,Q):
    n=np.zeros_like(P); f=np.cross(P[Q[:,2]]-P[Q[:,0]],P[Q[:,3]]-P[Q[:,1]])
    for k in range(4): np.add.at(n,Q[:,k],f)
    return n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-9)
Nn=normals(V,fv)
body=np.zeros(N,bool); body[fv]=True
print('рост',np.ptp(V[body][:,1]),'костей',len(order))
hand=W[:,[B('wrist.L'),B('wrist.R')]].sum(1); foot=W[:,[B('foot.L'),B('foot.R')]].sum(1)
hy=lambda n:J(by[n]['head'])[1]
hip=hy('upperleg01.L'); knee=hy('lowerleg01.L'); ank=hy('foot.L'); waist=hip+1.35
arm=sum(W[:,B(f'{n}.{s}')] for s in 'LR' for n in('clavicle','upperarm01','lowerarm01','lowerarm02','wrist'))
Vf=lambda c:c[fv].mean(1)
y=V[:,1]; hem=hip-(hip-knee)*.66; sock=ank+(knee-ank)*.52
isH=Vf(hand)>.6; isB=((Vf(y)<sock)); isS=(Vf(y)<waist)&(Vf(y)>hem)&(Vf(arm)<.3)
parts=[]
def part(name,F,P,U=None,FU=None,Wt=W):
    # вершины по парам (точка, uv)
    if U is None: key=np.stack([F.ravel(),np.zeros(F.size,int)],1)
    else: key=np.stack([F.ravel(),FU.ravel()],1)
    u,inv=np.unique(key,axis=0,return_inverse=True); inv=inv.reshape(-1,F.shape[1])
    tri=np.concatenate([inv[:,[0,1,2]],inv[:,[0,2,3]]]) if F.shape[1]==4 else inv
    tri=tri[(tri[:,0]!=tri[:,1])&(tri[:,1]!=tri[:,2])&(tri[:,0]!=tri[:,2])]
    w=Wt[u[:,0]]; top=np.argsort(-w,1)[:,:4]; ww=np.take_along_axis(w,top,1); ww/=ww.sum(1,keepdims=True)
    parts.append((name,P[u[:,0]],U[u[:,1]] if U is not None else np.zeros((len(u),2)),top,ww,tri))
bare=~isH&~isB&~(isS&(Vf(y)<waist-.35)&(Vf(y)>hem+.55)); part('skin',fv[bare],V,uv,fu[bare])
# шорты: оболочка вокруг бёдер, книзу шире
k=np.clip((waist-y)/(waist-hem),0,1); leg=np.sign(V[:,0]); P2=V+Nn*(.1+.34*k[:,None]**1.2)
P2[:,2]+=np.sin(V[:,0]*9)*.05*k
P2[:,1]=np.where(P2[:,1]<hem+.42,hem,np.minimum(P2[:,1],waist-.12)); part('shorts',fv[isS],P2,np.stack([V[:,0]/8+.5,(y-hem)/(waist-hem)],1),fv[isS])
tor=body&(W[:,[B('root'),B('spine04')]].sum(1)>.5)&(np.abs(y-waist+.2)<.6)&(arm<.1); c0=V[tor].mean(0); n=56; ring=[]; rw=[]; tv=V[tor]; tw=W[tor]; ta=np.arctan2(tv[:,2]-c0[2],tv[:,0]-c0[0]); tr=np.hypot(tv[:,2]-c0[2],tv[:,0]-c0[0])
rad=np.array([np.sort(tr[np.abs((ta-q+np.pi)%(2*np.pi)-np.pi)<.22])[-3:].mean() for q in np.arange(n)*2*np.pi/n]); rad=(np.roll(rad,1)+rad*2+np.roll(rad,-1))/4
for yy,dr in ((waist-.46,.07),(waist-.42,.12),(waist+.02,.12),(waist+.06,.07),(waist+.05,-.25)):
    for q in range(n):
        a_=q*2*np.pi/n; ring.append([c0[0]+np.cos(a_)*(rad[q]+dr),yy,c0[2]+np.sin(a_)*(rad[q]+dr)]); rw.append(tw[np.argmin(((tv-np.array(ring[-1]))**2).sum(1))])
rq=np.array([[r*n+q,(r+1)*n+q,(r+1)*n+(q+1)%n,r*n+(q+1)%n] for r in range(4) for q in range(n)]); part('band',rq,np.array(ring),Wt=np.array(rw))
part('boots',fv[isB],V+Nn*(.09+.05*(foot[:,None]>.5)))
# --- накладки: глаза, брови, волосы
def proxy(f,name,shift=0):
    m,a=load('proxies/'+f+'.pack'); r=a['refs'].reshape(-1,3); w=a['weights'].reshape(-1,3); o=a['offsets'].reshape(-1,3) if len(a['offsets']) else np.zeros((len(r),3))
    sc=np.array([abs(V[p][ax]-V[q][ax])/d for ax,(p,q,d) in enumerate(m['scale'])])
    X=(V[r]*w[:,:,None]).sum(1)+o*sc; WW=(W[r]*w[:,:,None]).sum(1); WW=np.maximum(WW,0); WW/=np.maximum(WW.sum(1,keepdims=True),1e-9)
    F=a['faceVerts'].reshape(-1,4).astype(int); U=a['uvs'].reshape(-1,2); part(name,F,X,U,a['faceUVs'].reshape(-1,4).astype(int),WW)
proxy('eyes_low-poly','eyes'); proxy('eyebrows_eyebrow001','brows'); proxy('hair_short04','hair')
lo=V[body].min(0); foot0=(V+Nn*.14)[fv[isB]].reshape(-1,3)[:,1].min()
blob=b''; H={'bones':[{**x,'h':[round((x['h'][0])*.1,4),round((x['h'][1]-foot0)*.1,4),round(x['h'][2]*.1,4)]} for x in skel],'parts':[]}
for name,p,u,j,w,tri in parts:
    p=p.copy(); p[:,1]-=foot0; p*=.1
    w8=np.round(w*255).astype(int); w8[:,0]+=255-w8.sum(1)
    e={'name':name,'v':len(p),'i':tri.size,'o':len(blob)}
    blob+=np.round(p*8000).astype('<i2').tobytes()
    blob+=np.round(np.clip(u,0,1)*65535).astype('<u2').tobytes(); blob+=j.astype('u1').tobytes(); blob+=w8.astype('u1').tobytes(); blob+=tri.astype('<u2').tobytes(); blob+=b'\0'*(-len(blob)%4); H['parts'].append(e); print(e)
h=json.dumps(H,separators=(',',':')).encode(); h+=b' '*(-len(h)%4)
open(OUT+'fighter.bin','wb').write(struct.pack('<I',len(h))+h+blob); print(len(h)+len(blob))
Tx=A+'textures/'
for i,f in enumerate(['skin_young_caucasian_male','skin_young_african_male','skin_middleage_caucasian_male','skin_young_asian_male']): Image.open(Tx+f+'.jpg').convert('RGB').resize((1024,1024),3).save(OUT+f'skin{i}.webp',quality=82)
Image.open(Tx+'hair_short04.png').resize((512,512),3).save(OUT+'hair.webp',quality=80); Image.open(Tx+'eyebrows_eyebrow001.png').resize((256,256),3).save(OUT+'brows.webp',quality=80); Image.open(Tx+'eyes_brown.png' if __import__('os').path.exists(Tx+'eyes_brown.png') else Tx+'eyes_brown.jpg').convert('RGBA').resize((256,256),3).save(OUT+'eyes.webp',quality=85)
