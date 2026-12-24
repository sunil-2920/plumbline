// Turns a Rocketbox athlete into our resting body: 15 bones, small binary mesh, one picture.
import fs from 'fs'; import zlib from 'zlib'; import { execFileSync } from 'child_process'
globalThis.document={createElementNS:()=>({addEventListener(){},removeEventListener(){},set src(v){}})};globalThis.window=globalThis;globalThis.self=globalThis
const {FBXLoader}=await import('three/examples/jsm/loaders/FBXLoader.js'); const T=await import('three')
const [,,file,code,out]=process.argv, R='../rocketbox/'
const b=fs.readFileSync(R+file+'.fbx'),g=new FBXLoader().parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.length),''); g.updateMatrixWorld(true)
let mesh; const J={}; g.traverse(o=>{if(o.isSkinnedMesh)mesh=o; if(o.isBone)J[o.name.replace('Bip01_','')]=new T.Vector3().setFromMatrixPosition(o.matrixWorld).multiplyScalar(.01)})
const V=(x,y,z)=>new T.Vector3(x,y,z), rad=Math.PI/180, ARM=V(Math.sin(42*rad),-Math.cos(42*rad),0), LEG=V(Math.sin(6*rad),-Math.cos(6*rad),0)
const sh=V(.18,1.42,0),hip=V(.1,.92,0),el=sh.clone().addScaledVector(ARM,.28),wr=sh.clone().addScaledVector(ARM,.53),kn=hip.clone().addScaledVector(LEG,.42),an=hip.clone().addScaledVector(LEG,.84)
const flip=(v,s)=>V(v.x*s,v.y,v.z), M={}
// Maps segment A-B of the model onto a-b of ours: a turn plus a stretch along the segment.
const seg=(A,B,a,c)=>{const d0=B.clone().sub(A),d1=c.clone().sub(a),k=d1.length()/d0.length(),q=new T.Quaternion().setFromUnitVectors(d0.clone().normalize(),d1.clone().normalize()),n=d0.clone().normalize()
 const S=new T.Matrix4().set(1+(k-1)*n.x*n.x,(k-1)*n.x*n.y,(k-1)*n.x*n.z,0,(k-1)*n.y*n.x,1+(k-1)*n.y*n.y,(k-1)*n.y*n.z,0,(k-1)*n.z*n.x,(k-1)*n.z*n.y,1+(k-1)*n.z*n.z,0,0,0,0,1)
 return new T.Matrix4().makeTranslation(a.x,a.y,a.z).multiply(new T.Matrix4().makeRotationFromQuaternion(q)).multiply(S).multiply(new T.Matrix4().makeTranslation(-A.x,-A.y,-A.z))}
const hm=J.L_Thigh.clone().add(J.R_Thigh).multiplyScalar(.5), sm=J.L_UpperArm.clone().add(J.R_UpperArm).multiplyScalar(.5)
M[0]=new T.Matrix4().makeTranslation(0,.92-hm.y,-hm.z)
const ky=(1.42-.92)/(sm.y-hm.y); M[1]=new T.Matrix4().makeTranslation(0,.92,0).multiply(new T.Matrix4().makeScale(+(process.env.WX||.93),ky,1)).multiply(new T.Matrix4().makeTranslation(0,-hm.y,-sm.z))
const neckTop=J.Head.clone().applyMatrix4(M[1]); M[2]=new T.Matrix4().makeTranslation(0,neckTop.y-J.Head.y,neckTop.z-J.Head.z+.004)
for(const [k,s] of [['L',1],['R',-1]]){const o=s>0?0:1; const f=v=>flip(v,s)
 M[3+o]=seg(J[k+'_UpperArm'],J[k+'_Forearm'],f(sh),f(el)); M[5+o]=seg(J[k+'_Forearm'],J[k+'_Hand'],f(el),f(wr))
 const hq=new T.Matrix4().extractRotation(M[5+o]); const tip=J[k+'_Finger2'].clone(); 
 // The hand carries straight on from the forearm.
 const d=tip.sub(J[k+'_Hand']).normalize(), q=new T.Quaternion().setFromUnitVectors(d,f(ARM)); M[7+o]=new T.Matrix4().makeTranslation(...f(wr).toArray()).multiply(new T.Matrix4().makeRotationFromQuaternion(q)).multiply(new T.Matrix4().makeTranslation(...J[k+'_Hand'].clone().negate().toArray()))
 // Thumb forward.
 {const p=J[k+'_Finger1'].clone().applyMatrix4(M[7+o]).sub(J[k+'_Finger4'].clone().applyMatrix4(M[7+o])),ax=f(ARM); p.addScaledVector(ax,-p.dot(ax)).normalize(); const a=Math.atan2(ax.dot(p.clone().cross(V(0,0,1))),p.z); M[7+o]=new T.Matrix4().makeTranslation(...f(wr).toArray()).multiply(new T.Matrix4().makeRotationAxis(ax,a)).multiply(new T.Matrix4().makeTranslation(...f(wr).negate().toArray())).multiply(M[7+o])}
 M[9+o]=seg(J[k+'_Thigh'],J[k+'_Calf'],f(hip),f(kn)); M[11+o]=seg(J[k+'_Calf'],J[k+'_Foot'],f(kn),f(an))
 const A=J[k+'_Foot']; M[13+o]=new T.Matrix4().makeTranslation(...f(an).toArray()).multiply(new T.Matrix4().makeRotationY(-s*8*rad)).multiply(new T.Matrix4().makeScale(1,an.y/A.y,1)).multiply(new T.Matrix4().makeTranslation(-A.x,-A.y,-A.z))
}
// The same hand closed around a handle: every finger bone turns toward the palm, joint after joint.
const curl={}; for(const [k,s] of [['L',1],['R',-1]]){const h=J[k+'_Hand'],d=J[k+'_Finger2'].clone().sub(h).normalize(),t=J[k+'_Finger1'].clone().sub(J[k+'_Finger4']),n=d.clone().cross(t).multiplyScalar(s).normalize()
 for(const f of [0,1,2,3,4]){let m=new T.Matrix4(); const deg=f?[58,88,55]:[24,32,38]; ['','1','2'].forEach((q,i)=>{const name=k+'_Finger'+f+q,p=J[name]; const next=J[k+'_Finger'+f+(i<2?String(i+1):'2')], fd=(i<2?next.clone().sub(p):p.clone().sub(J[k+'_Finger'+f+'1'])).normalize()
  const ax=f?fd.clone().cross(n).normalize():(i?fd.clone().cross(d.clone().multiplyScalar(-.2).add(n).addScaledVector(t.clone().normalize(),-1.1)).normalize():fd.clone().cross(n.clone().addScaledVector(t.clone().normalize(),-.5)).normalize())
  m=m.clone().multiply(new T.Matrix4().makeTranslation(...p.toArray())).multiply(new T.Matrix4().makeRotationAxis(ax,deg[i]*rad)).multiply(new T.Matrix4().makeTranslation(...p.clone().negate().toArray())); curl[name]=m})}}
const curls=mesh_=>mesh_.skeleton.bones.map(x=>curl[x.name.replace('Bip01_','')])
const to=n=>{n=n.replace('Bip01_',''); const o=n.startsWith('R_')?1:0; if(/Clavicle/.test(n))return [[1,1]]; if(/UpperArm/.test(n))return [[3+o,1]]; if(/Forearm/.test(n))return [[5+o,1]]; if(/_(Hand|Finger)/.test(n))return [[7+o,1]]; if(/Thigh/.test(n))return [[9+o,1]]; if(/Calf/.test(n))return [[11+o,1]]; if(/Foot|Toe/.test(n))return [[13+o,1]]
 if(n==='Spine')return [[0,.75],[1,.25]]; if(n==='Spine1')return [[0,.25],[1,.75]]; if(n==='Spine2')return [[1,1]]; if(n==='Neck')return [[1,.55],[2,.45]]; if(n==='Bip01'||n==='Pelvis')return [[0,1]]; return [[2,1]]}
const map=mesh.skeleton.bones.map(x=>to(x.name)), at=mesh.geometry.attributes, W=mesh.matrixWorld, NM=new T.Matrix3().getNormalMatrix(W)
const N=at.position.count, mat=new Uint8Array(N); for(const q of mesh.geometry.groups)mat.fill(q.materialIndex,q.start,q.start+q.count)
const names=[].concat(mesh.material).map(m=>m.name), cols=names.map(n=>/head/.test(n)?1:/opacity/.test(n)?2:0)
const fing=curls(mesh); let uvr=[9,9,-9,-9]; const verts=[],ix=new Map(),index=[]
for(let i=0;i<N;i++){
 const w=new Float64Array(15); for(let k=0;k<4;k++){const s=at.skinWeight.getComponent(i,k); if(s)for(const [q,f] of map[at.skinIndex.getComponent(i,k)])w[q]+=s*f}
 const o=V().fromBufferAttribute(at.position,i).applyMatrix4(W).multiplyScalar(.01), n0=V().fromBufferAttribute(at.normal,i).applyMatrix3(NM).normalize(), p=V(0,0,0), n=V(0,0,0); let sum=0; for(const x of w)sum+=x
 for(let q=0;q<15;q++)if(w[q]){w[q]/=sum; p.addScaledVector(o.clone().applyMatrix4(M[q]),w[q]); n.addScaledVector(n0.clone().applyMatrix3(new T.Matrix3().getNormalMatrix(M[q])).normalize(),w[q])} n.normalize()
 if(process.env.SLIM&&mat[i]===0){const o=p.x>0?0:1,sg=o?-1:1,leg=w[9+o]+w[11+o]; if(leg>.02){const hp=flip(hip,sg),kp=flip(kn,sg),ap=flip(an,sg),top=p.y>kp.y,A0=top?hp:kp,B0=top?kp:ap,ax=B0.clone().sub(A0),t=Math.min(1,Math.max(0,p.clone().sub(A0).dot(ax)/ax.lengthSq())),c=A0.clone().addScaledVector(ax,t),d=(top?0:1)+t,ks=[[0,1],[.35,.9],[1,.8],[1.35,.78],[2,.62]],z=ks.findIndex(q=>q[0]>=d),[d0,f0]=ks[Math.max(0,z-1)],[d1,f1]=ks[z],f=d1===d0?f1:f0+(f1-f0)*(d-d0)/(d1-d0),e=1-leg*(1-f); const r=p.clone().sub(c); r.y*=0; p.x=c.x+r.x*e; p.z=c.z+r.z*e }}
 let gp=null,gn=null; for(let k=0;k<4;k++)if(at.skinWeight.getComponent(i,k)>.001&&fing[at.skinIndex.getComponent(i,k)])gp=V(0,0,0)
 if(gp){gn=V(0,0,0);let tot=0; const hand=o.x>0?7:8; for(let k=0;k<4;k++){const s=at.skinWeight.getComponent(i,k);if(!s)continue; const bi=at.skinIndex.getComponent(i,k),F=fing[bi]??new T.Matrix4(),own=map[bi][0][0]; tot+=s; gp.addScaledVector(o.clone().applyMatrix4(F).applyMatrix4(M[own]),s); gn.addScaledVector(n0.clone().transformDirection(F).applyMatrix3(new T.Matrix3().getNormalMatrix(M[own])).normalize(),s)} gp.multiplyScalar(1/tot);gn.normalize()}
 let u=at.uv.getX(i),v=at.uv.getY(i); uvr=[Math.min(uvr[0],u),Math.min(uvr[1],v),Math.max(uvr[2],u),Math.max(uvr[3],v)]
 const c=cols[mat[i]], U=((c===1?1:0)+Math.min(.999,Math.max(.001,u)))/2, Vv=((c===2?1:0)+1-Math.min(.999,Math.max(.001,v)))/2
 const key=[p.x,p.y,p.z,n.x,n.y,n.z,U,Vv].map(x=>x.toFixed(4)).join()
 let id=ix.get(key); if(id===undefined){id=verts.length;ix.set(key,id); const t=[...w].map((x,q)=>[x,q]).sort((a,b)=>b[0]-a[0]).slice(0,4); verts.push({p,n,U,V:Vv,t,c,gp,gn})} index.push(id)}
// Bones share the hips and shoulders more evenly than the original, so deep bends stay round.
{const at0=v=>v.p.toArray().map(x=>x.toFixed(3)).join(),grp=new Map(); verts.forEach((v,i)=>{v.w=new Float64Array(15);for(const [x,q] of v.t)v.w[q]=x;(grp.get(at0(v))??grp.set(at0(v),[]).get(at0(v))).push(i)})
 const nb=new Map([...grp.keys()].map(k=>[k,new Set()])); for(let i=0;i<index.length;i+=3){const ks=[0,1,2].map(a=>at0(verts[index[i+a]]));for(const a of ks)for(const b2 of ks)if(a!==b2)nb.get(a).add(b2)}
 let W0=new Map([...grp].map(([k,l])=>[k,verts[l[0]].w])); for(let it=0;it<+(process.env.SMOOTH??4);it++){const W1=new Map();for(const [k,l] of grp){const p=verts[l[0]].p,on=Math.min(1,Math.max(0,1-Math.abs(p.y-.88)/.16))*(Math.abs(p.x)<.24?1:0)+Math.min(1,Math.max(0,1-Math.hypot(Math.abs(p.x)-.18,p.y-1.4)/.1)); const a=W0.get(k),S=nb.get(k); if(on<=0||!S.size){W1.set(k,a);continue} const m=new Float64Array(15);for(const q of S){const b2=W0.get(q);for(let z=0;z<15;z++)m[z]+=b2[z]/S.size} const f=Math.min(1,on)*.6; W1.set(k,a.map((x,z)=>x*(1-f)+m[z]*f))} W0=W1}
 for(const [k,l] of grp)for(const i of l){const w=W0.get(k),t=[...w].map((x,q)=>[x,q]).sort((a,b)=>b[0]-a[0]).slice(0,4),s=t.reduce((a,x)=>a+x[0],0);verts[i].t=t.map(([x,q])=>[x/s,q])}}
// Hair cards last, so what is behind them is already drawn.
{const a=[],h=[]; for(let i=0;i<index.length;i+=3)(verts[index[i]].c===2?h:a).push(...index.slice(i,i+3)); index.length=0; index.push(...a,...h)}
// Soft shade in folds: how much of the sky-side half sphere is free within 25 cm.
const tri=[]; for(let i=0;i<index.length;i+=3)if(verts[index[i]].c!==2)tri.push([0,1,2].map(k=>verts[index[i+k]].p)); const G=.06,grid=new Map(); tri.forEach((t,i)=>{const lo=[0,1,2].map(a=>Math.floor(Math.min(...t.map(p=>p.getComponent(a)))/G)),hi=[0,1,2].map(a=>Math.floor(Math.max(...t.map(p=>p.getComponent(a)))/G)); for(let x=lo[0];x<=hi[0];x++)for(let y=lo[1];y<=hi[1];y++)for(let z=lo[2];z<=hi[2];z++){const k=x+','+y+','+z;(grid.get(k)??grid.set(k,[]).get(k)).push(i)}})
const dirs=[];for(let i=0;i<40;i++){const y=1-2*(i+.5)/40,r=Math.sqrt(1-y*y),a=i*2.39996;dirs.push(V(r*Math.cos(a),y,r*Math.sin(a)))}
const ray=new T.Ray(),hitp=V(0,0,0); for(const v of verts){let free=0,all=0; for(const d of dirs){const c=d.dot(v.n); if(c<.15)continue; all+=c; ray.set(v.p.clone().addScaledVector(v.n,.004),d); let hit=false; const seen=new Set(); for(let s=0;s<.2&&!hit;s+=.03){const q=ray.origin.clone().addScaledVector(d,s),k=q.toArray().map(x=>Math.floor(x/G)).join(); if(seen.has(k))continue; seen.add(k); for(const i of grid.get(k)??[])if(ray.intersectTriangle(...tri[i],false,hitp)&&hitp.distanceTo(ray.origin)<.2){hit=true;break}} if(!hit)free+=c} v.s=.4+.6*free/all; if(v.c===1)v.s=.55+.45*free/all}
const n=verts.length,P=new Int16Array(n*3),Q=new Int8Array(n*4),X=new Uint16Array(n*2),B=new Uint8Array(n*4),Wt=new Uint8Array(n*4)
verts.forEach((v,i)=>{P.set([v.p.x,v.p.y,v.p.z].map(x=>Math.round(x*1e4)),i*3);Q.set([...v.n.toArray().map(x=>Math.round(x*127)),Math.round(v.s*127)],i*4);X.set([v.U,v.V].map(x=>Math.round(x*65535)),i*2);B.set(v.t.map(x=>x[1]),i*4);let t=v.t.map(x=>Math.round(x[0]*255));t[0]+=255-t.reduce((a,b)=>a+b);Wt.set(t,i*4)})
fs.mkdirSync(out,{recursive:true}); const nm=process.env.NAME
const I=new Uint16Array(index),gi=[...verts.keys()].filter(i=>verts[i].gp),GI=new Uint16Array(gi),GP=new Int16Array(gi.flatMap(i=>verts[i].gp.toArray().map(x=>Math.round(x*1e4)))),GN=new Int8Array(gi.flatMap(i=>verts[i].gn.toArray().map(x=>Math.round(x*127)))); fs.writeFileSync(`${out}/${nm}.bin`,Buffer.concat([Buffer.from(new Uint32Array([n,index.length,gi.length]).buffer),...[P,X,I,GI,GP,Q,B,Wt,GN].map(a=>Buffer.from(a.buffer))]))
let lo=V(9,9,9),hi=V(-9,-9,-9); verts.forEach(v=>{lo.min(v.p);hi.max(v.p)}); console.log(nm,'verts',n,'tris',index.length/3,'uv',uvr.map(x=>+x.toFixed(2)),'box',lo.toArray().map(x=>+x.toFixed(3)),hi.toArray().map(x=>+x.toFixed(3)),'mats',names)
// One picture: body left, head right, hair below.
const tga=f=>{const d=fs.readFileSync(R+f),w=d.readUInt16LE(12),h=d.readUInt16LE(14),bp=d[16]/8,o=18+d[0],top=d[17]&32;return{w,h,at:(x,y)=>{const i=o+((top?y:h-1-y)*w+x)*bp;return[d[i+2],d[i+1],d[i],bp>3?d[i+3]:255]}}}
const S=2048,H=1024,img=Buffer.alloc(S*S*4); const {tint}=await import('./tint.mjs')
const blit=(f,ox,oy,part)=>{const t=tga(f),k=t.w/H;for(let y=0;y<H;y++)for(let x=0;x<H;x++){const c=[0,0,0,0];let m=0;for(let a=0;a<k;a++)for(let e=0;e<k;e++){const q=t.at(x*k+a,y*k+e);m++;for(let z=0;z<4;z++)c[z]+=q[z]} const r=tint(nm,part,x/H,y/H,c.map(z=>z/m));img.set(r.map(z=>Math.max(0,Math.min(255,Math.round(z)))),((oy+y)*S+ox+x)*4)}}
blit(code+'_body_color.tga',0,0,'body');blit(code+'_head_color.tga',H,0,'head');if(names.some(x=>/opacity/.test(x)))blit(code+'_opacity_color.tga',0,H,'hair')
const crcT=[...Array(256)].map((_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0}),chunk=(t,d)=>{const q=Buffer.concat([Buffer.from(t),d]);let c=~0;for(const x of q)c=crcT[(c^x)&255]^(c>>>8);const l=Buffer.alloc(4),e=Buffer.alloc(4);l.writeUInt32BE(d.length);e.writeUInt32BE(~c>>>0);return Buffer.concat([l,q,e])}
const hd=Buffer.alloc(13);hd.writeUInt32BE(S);hd.writeUInt32BE(S,4);hd[8]=8;hd[9]=6; const raw=Buffer.alloc(S*(S*4+1));for(let y=0;y<S;y++)img.copy(raw,y*(S*4+1)+1,y*S*4,(y+1)*S*4)
fs.writeFileSync(`${nm}.png`,Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',hd),chunk('IDAT',zlib.deflateSync(raw,{level:1})),chunk('IEND',Buffer.alloc(0))]))
execFileSync('/opt/homebrew/bin/cwebp',['-quiet','-q','82','-alpha_q','80',`${nm}.png`,'-o',`${out}/${nm}.webp`])
