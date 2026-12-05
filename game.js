const T=THREE,$=s=>document.querySelector(s),PX=0.05625,CS=2.5,MW=48,MH=32,D2R=Math.PI/180;
/* ========== MAPA: TRINCHEIRAS DA 2ª GUERRA (gerado) ========== */
const HT={'#':6,'.':1.6,t:0,a:.4,b:.8,d:1.2,s:2.4,x:2.4,w:2.2,B:4.5,c:1.2,k:.8,p:6,h:3.4};
const MAP=(()=>{let sd=7;const rnd=()=>(sd=(sd*16807)%2147483647)/2147483647,M=[...Array(MH)].map(()=>Array(MW).fill('.')),S=(i,j,c,o)=>{if(M[j]&&M[j][i]!==undefined&&(o||M[j][i]=='.'))M[j][i]=c};
 for(let i=0;i<MW;i++)for(let j=0;j<MH;j++)if(i<1||j<1||i>MW-2||j>MH-2)M[j][i]='#';
 for(const m of[0,1]){const Y=j=>m?MH-1-j:j,front=7,sup=4;
  for(let i=3;i<MW-3;i++){const r=front+((i/6|0)%2)*2;S(i,Y(r),'t',1);S(i,Y(sup),'t',1);if(i%6==0)for(let k=Math.min(r,r-2);k<=Math.max(r,r+2);k++)S(i,Y(k),'t',1)}
  for(const c of[10,24,38])for(let j=sup;j<=front+2;j++)S(c,Y(j),'t',1);
  for(let i=3;i<MW-3;i++){const r=front+((i/6|0)%2)*2;if(i%5!=2){S(i,Y(r+1),'s');S(i,Y(r+2),'s')}}
  for(const c of[6,20,34,44]){S(c,Y(sup-1),'a',1);S(c,Y(sup-2),'b',1);S(c,Y(sup-3),'d',1)}
  for(const c of[12,36]){for(let k=1;k<=3;k++)S(c,Y(front+k),'.',1);S(c,Y(front+1),'a',1);S(c,Y(front+2),'b',1);S(c,Y(front+3),'d',1);S(c-1,Y(front+3),'.',1);S(c+1,Y(front+3),'.',1)}
  for(let i=4;i<MW-4;i+=3)if(rnd()<.7){S(i,Y(front+5+(rnd()*2|0)),'w')}
  S(23,Y(1+1),'B',1);S(24,Y(2),'B',1);S(25,Y(2),'B',1)}
 for(let n=0;n<16;n++){const i=4+rnd()*(MW-8)|0,j=11+rnd()*10|0;S(i,j,'k');for(const[a,b]of[[1,0],[-1,0],[0,1],[0,-1]])S(i+a,j+b,'c')}
 for(let n=0;n<12;n++)S(4+rnd()*(MW-8)|0,12+rnd()*8|0,'x');for(let n=0;n<8;n++)S(3+rnd()*(MW-6)|0,11+rnd()*10|0,'p');
 for(let i=20;i<=27;i++){S(i,13,'h',1);S(i,18,'h',1)}for(let j=14;j<=17;j++){S(20,j,'h',1);S(27,j,'h',1)}S(23,13,'.',1);S(24,13,'.',1);S(23,18,'.',1);S(24,18,'.',1);S(21,18,'.',1);
 return M.map(r=>r.join(''))})();
const hgt=(x,z)=>{const r=MAP[Math.floor(z/CS)];const c=r?r[Math.floor(x/CS)]:'#';return HT[c]??6};
const cellC=(x,z)=>{const r=MAP[Math.floor(z/CS)];return r?r[Math.floor(x/CS)]:'#'};
const blk=(x,y,z,r)=>[[-r,-r],[r,-r],[-r,r],[r,r]].some(o=>hgt(x+o[0],z+o[1])>y+.42);
const moveE=(e,dx,dz,r)=>{if(!blk(e.x+dx,e.y,e.z,r))e.x+=dx;if(!blk(e.x,e.y,e.z+dz,r))e.z+=dz};
function grav(e,dt){e.vy-=18*dt;e.y+=e.vy*dt;const g=hgt(e.x,e.z);if(e.y<=g){e.y=g;e.vy=0;e.on=true}else e.on=false}
/* BFS nos tiles: trincheiras de verdade */
const walk=(i,j)=>MAP[j]&&MAP[j][i]!==undefined&&HT[MAP[j][i]]<=2;
function path(sx,sz,tx,tz){const si=sx/CS|0,sj=sz/CS|0,ti=tx/CS|0,tj=tz/CS|0,k=(i,j)=>j*MW+i,pr=new Map([[k(si,sj),-1]]),q=[[si,sj]];
 for(let h=0;h<q.length;h++){const[i,j]=q[h];if(i==ti&&j==tj)break;for(const[a,b]of[[1,0],[-1,0],[0,1],[0,-1]]){const ni=i+a,nj=j+b;if(!walk(ni,nj)||pr.has(k(ni,nj)))continue;if(Math.abs(HT[MAP[nj][ni]]-HT[MAP[j][i]])>.42)continue;pr.set(k(ni,nj),k(i,j));q.push([ni,nj])}}
 if(!pr.has(k(ti,tj)))return[];const o=[];for(let c=k(ti,tj);c!=-1&&c!=k(si,sj);c=pr.get(c))o.unshift([(c%MW+.5)*CS,((c/MW|0)+.5)*CS]);return o}
/* ========== ESTADO ========== */
const cfg={sens:1,bots:8,skin:SKINS_DB[0].id,ld:{p:{id:'ak47',att:{}},s:{id:'glock_17',att:{}}}};
let ren,scene,cam,holder,run=false,inited=false,AC,NB,cur=0,aimOn=false,aimT=0,bobT=0,walkT=0,camBob=0,weatherLines=null,weatherOffsets=null,weatherY=null,mvAmt=0,firing=false,sprint=false,crouch=false,bloom=0,tscale=1,tsT=0,punch=0,sup=0,bt=0,artT=20,seq=0;
const clock=new T.Clock(),keys={},bots=[],fx=[],pool=[],bul=[],gren=[],crates=[],WS=[null,null],SK={},Pl={x:0,y:0,z:0,vy:0,hp:100,ar:50,gr:2,st:100,dead:false,k:0,d:0,yaw:0,pitch:0,rec:0,on:true,rt:0,shake:0,eye:1.62,fcd:0,act:null,burst:0};
const mv={x:0,y:0},G=()=>WS[cur],rv=s=>new T.Vector3((Math.random()-.5)*s,Math.random()*s,(Math.random()-.5)*s),V=(x,y,z)=>new T.Vector3(x,y,z);
let grenadeView=null,grenadeViewSkin=null;
/* ========== SKINS / PERSONAGEM (original) ========== */
function paint(o,k=1){const c=document.createElement('canvas');c.width=c.height=64*k;const g=c.getContext('2d');g.scale(k,k);const R=(x,y,w,h,col)=>{g.fillStyle=col;g.fillRect(x,y,w,h)};
 R(0,0,32,16,o.skin);R(8,0,8,8,o.hair);R(0,8,32,2,o.hair);R(24,8,8,8,o.hair);R(9,12,2,1,'#fff');R(10,12,1,1,o.eye);R(13,12,2,1,'#fff');R(13,12,1,1,o.eye);R(11,14,2,1,'#9a5040');
 R(16,16,24,16,o.shirt);if(o.vest)R(20,20,8,8,o.vest);R(16,30,24,2,o.belt);R(40,16,16,16,o.skin);R(40,20,16,4,o.shirt);R(32,48,16,16,o.skin);R(32,52,16,4,o.shirt);R(0,16,16,16,o.pants);R(16,48,16,16,o.pants);R(0,28,16,4,o.shoe);R(16,60,16,4,o.shoe);return c}
const imgLoad=s=>new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=no;i.src=s});
function norm(img){const w=img.width,k=w/64,c=document.createElement('canvas');c.width=c.height=w;const g=c.getContext('2d');g.imageSmoothingEnabled=false;g.drawImage(img,0,0);if(img.height<w){const s=16*k;g.drawImage(img,0,s,s,s,s,3*s,s,s);g.drawImage(img,40*k,s,s,s,32*k,3*s,s,s)}return c}
async function getSkin(s){if(SK[s.id])return SK[s.id];let c=null;if(s.src){try{c=norm(await imgLoad(s.src));c.getContext('2d').getImageData(0,0,1,1)}catch(e){c=null}}
 if(!c)c=paint(s.paint||SKINS_DB[0].paint,s.hd?2:1);const t=new T.CanvasTexture(c);t.magFilter=t.minFilter=T.NearestFilter;t.generateMipmaps=false;
 return SK[s.id]={c,s,m:new T.MeshLambertMaterial({map:t}),m2:new T.MeshLambertMaterial({map:t,transparent:true,alphaTest:.5,side:T.DoubleSide})}}
function box(w,h,d,u,v,inf=0){const g=new T.BoxGeometry((w+inf)*PX,(h+inf)*PX,(d+inf)*PX),R=[[u+d+w,v+d,d,h],[u,v+d,d,h],[u+d,v,w,d],[u+d+w,v,w,d],[u+d,v+d,w,h],[u+2*d+w,v+d,w,h]],uv=g.attributes.uv;
 R.forEach((r,i)=>{const a=r[0]/64,b=(r[0]+r[2])/64,c=1-r[1]/64,e=1-(r[1]+r[3])/64;uv.setXY(i*4,a,c);uv.setXY(i*4+1,b,c);uv.setXY(i*4+2,a,e);uv.setXY(i*4+3,b,e)});return g}
function makeChar(sk){const g=new T.Group(),aw=sk.s.slim?3:4;g.p={};const add=(n,w,h,d,u,v,u2,v2,x,y,piv,part)=>{const pv=new T.Group();pv.position.set(x*PX,y*PX,0);
 const m=new T.Mesh(box(w,h,d,u,v),sk.m),o=new T.Mesh(box(w,h,d,u2,v2,1),sk.m2);m.position.y=o.position.y=(piv?-h/2:h/2)*PX;m.userData.part=o.userData.part=part;pv.add(m,o);g.add(pv);g.p[n]=pv};
 add('head',8,8,8,0,0,32,0,0,24,0,'head');add('body',8,12,4,16,16,16,32,0,12,0,'body');add('ra',aw,12,4,40,16,40,32,-(4+aw/2),24,1,'body');add('la',aw,12,4,32,48,48,48,4+aw/2,24,1,'body');
 add('rl',4,12,4,0,16,0,32,-2,12,1,'body');add('ll',4,12,4,16,48,0,48,2,12,1,'body');return g}
/* ========== AUDIO / FX ========== */
function snd(d,v,f){if(!AC)return;const t=AC.currentTime,s=AC.createBufferSource(),fl=AC.createBiquadFilter(),g=AC.createGain();s.buffer=NB;fl.frequency.value=f;fl.type='lowpass';g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.001,t+d);s.connect(fl);fl.connect(g);g.connect(AC.destination);s.start(t,Math.random());s.stop(t+d)}
function tone(f,d,v,ty='square'){if(!AC)return;const o=AC.createOscillator(),g=AC.createGain(),t=AC.currentTime;o.type=ty;o.frequency.value=f;g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.001,t+d);o.connect(g);g.connect(AC.destination);o.start(t);o.stop(t+d)}
function spawn(p,v,col,life,size,gr=14,b=.3){let m=pool.find(x=>!x.visible);if(!m)return;m.visible=true;m.position.copy(p);m.v=v;m.life=m.l0=life;m.s=size;m.gr=gr;m.b=b;m.material.color.set(col);m.scale.setScalar(size)}
const burst=(p,col,n,s,sz=.04)=>{for(let i=0;i<n;i++)spawn(p,rv(s),col,.5+Math.random()*.5,sz*(.6+Math.random()))};
function smoke(p,n,s=1.5,col=0x777777){for(let i=0;i<n;i++)spawn(p,rv(s).add(V(0,s*.5,0)),col,1+Math.random(),.15+Math.random()*.25,-.6,0)}
function feed(t){const f=$('#feed');f.textContent=t;clearTimeout(feed.h);feed.h=setTimeout(()=>f.textContent='',3200)}
const decals=[];function decal(p,d,col=0x222222){const m=decals.length>70?decals.shift():new T.Mesh(new T.BoxGeometry(.1,.1,.01),new T.MeshBasicMaterial({color:col}));if(!m.parent)scene.add(m);m.material.color.set(col);m.position.copy(p);m.lookAt(p.clone().sub(d));decals.push(m)}
const hit=(k)=>{const h=$('#hit');h.style.opacity=1;h.style.color=k==2?'#ff0':k==1?'#f44':'#fff';clearTimeout(hit.h);hit.h=setTimeout(()=>h.style.opacity=0,140)};
/* ========== MUNDO ========== */
function tex(fn,rep){const c=document.createElement('canvas');c.width=c.height=32;fn(c.getContext('2d'));const t=new T.CanvasTexture(c);t.magFilter=T.NearestFilter;t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(rep,rep);return t}
const noise=(g,n,a)=>{for(let i=0;i<n;i++){g.fillStyle=`rgba(0,0,0,${Math.random()*a})`;g.fillRect(Math.random()*32|0,Math.random()*32|0,2,2)}};
function buildWorld(){
 scene.background=new T.Color(0x87908e);/* Fog distante com tom de terra úmida: evita que a parte baixa das trincheiras vire um plano cinza/branco. */scene.fog=new T.Fog(0x5d5142,46,168);scene.add(new T.HemisphereLight(0xd4d9d2,0x43372b,1.02));const sun=new T.DirectionalLight(0xe0d0b6,.68);sun.position.set(30,60,20);scene.add(sun);
 // Textura ambiental de solo molhado: sem alterar colisões ou geometria do mapa.
 const groundCanvas=document.createElement('canvas');groundCanvas.width=groundCanvas.height=256;const gg=groundCanvas.getContext('2d');gg.fillStyle='#594633';gg.fillRect(0,0,256,256);let gs=137;const grnd=()=>((gs=(gs*16807)%2147483647)/2147483647);
// Camadas de terra: manchas largas, sulcos suaves e grãos de lama para evitar o piso cinza e liso.
for(let i=0;i<78;i++){const x=grnd()*256,y=grnd()*256,r=8+grnd()*34,rg=gg.createRadialGradient(x,y,1,x,y,r);const dark=grnd()>.48;rg.addColorStop(0,dark?'rgba(27,25,20,.40)':'rgba(173,132,83,.28)');rg.addColorStop(.72,dark?'rgba(42,35,27,.19)':'rgba(145,112,72,.13)');rg.addColorStop(1,'rgba(70,55,38,0)');gg.fillStyle=rg;gg.beginPath();gg.ellipse(x,y,r,r*(.28+grnd()*.45),grnd()*Math.PI,0,Math.PI*2);gg.fill()}
for(let i=0;i<2600;i++){const v=grnd();gg.fillStyle=v>.58?`rgba(23,24,21,${.045+grnd()*.17})`:`rgba(190,151,100,${.025+grnd()*.11})`;gg.fillRect(grnd()*256,grnd()*256,1+grnd()*5,1+grnd()*3)}
for(let i=0;i<36;i++){const x=grnd()*256,y=grnd()*256;gg.strokeStyle=`rgba(27,27,23,${.10+grnd()*.12})`;gg.lineWidth=1+grnd()*2;gg.beginPath();gg.moveTo(x,y);gg.quadraticCurveTo(x+grnd()*14-7,y+grnd()*8-4,x+grnd()*30-15,y+grnd()*18-9);gg.stroke()}
const wetGround=new T.CanvasTexture(groundCanvas);wetGround.wrapS=wetGround.wrapT=T.RepeatWrapping;wetGround.repeat.set(MW/2.4,MH/2.4);wetGround.magFilter=T.LinearFilter;wetGround.minFilter=T.LinearMipmapLinearFilter;wetGround.generateMipmaps=true;wetGround.encoding=T.sRGBEncoding;wetGround.anisotropy=Math.min(ren.capabilities.getMaxAnisotropy(),4);
 const mud=tex(g=>{g.fillStyle='#514234';g.fillRect(0,0,32,32);noise(g,90,.3);g.fillStyle='#30271f';for(let i=0;i<8;i++)g.fillRect(Math.random()*30|0,Math.random()*30|0,3,2)},1),
 bag=tex(g=>{g.fillStyle='#8a7a55';g.fillRect(0,0,32,32);g.fillStyle='#5e5238';for(let y=0;y<32;y+=8){g.fillRect(0,y,32,1);for(let x=(y/8%2)*8;x<32;x+=16)g.fillRect(x,y,1,8)}noise(g,50,.2)},1),
 wood=tex(g=>{g.fillStyle='#6a5030';g.fillRect(0,0,32,32);g.fillStyle='#3e2e1a';for(let x=0;x<32;x+=8)g.fillRect(x,0,1,32);noise(g,40,.2)},1),
 conc=tex(g=>{g.fillStyle='#7d7f7a';g.fillRect(0,0,32,32);noise(g,80,.25);g.fillStyle='#444';g.fillRect(0,15,32,1)},1),
 dirt=tex(g=>{g.fillStyle='#6e5b3d';g.fillRect(0,0,32,32);noise(g,100,.28)},1);
 const fl=new T.Mesh(new T.PlaneGeometry(MW*CS,MH*CS),new T.MeshLambertMaterial({map:wetGround}));fl.rotation.x=-Math.PI/2;fl.position.set(MW*CS/2,0,MH*CS/2);scene.add(fl);
 const MT={'.':[dirt,0xffffff],a:[dirt,0xdddddd],b:[dirt,0xdddddd],d:[dirt,0xdddddd],c:[dirt,0xbbaa99],k:[dirt,0x998877],s:[bag,0xffffff],x:[wood,0x999999],w:[wood,0x555555],B:[conc,0xffffff],'#':[conc,0xaaaaaa],p:[wood,0x7a6a55],h:[conc,0xcfc8b8]},cells={};
 MAP.forEach((r,j)=>[...r].forEach((c,i)=>{if(c!='t')(cells[c]=cells[c]||[]).push([i,j])}));
 for(const[ch,L]of Object.entries(cells)){const hh=HT[ch],sc=ch=='p'?.35:ch=='x'||ch=='w'?.5:1,im=new T.InstancedMesh(new T.BoxGeometry(CS*sc,hh,CS*sc),new T.MeshLambertMaterial({map:MT[ch][0]}),L.length),m4=new T.Matrix4(),cc=new T.Color();
  L.forEach((c,n)=>{m4.setPosition((c[0]+.5)*CS,hh/2,(c[1]+.5)*CS);im.setMatrixAt(n,m4);im.setColorAt(n,cc.set(MT[ch][1]).multiplyScalar(.85+Math.random()*.15))});scene.add(im)}
 // Piso dedicado para o fundo das trincheiras. As células 't' não têm bloco vertical;
 // sem este revestimento ficavam dependentes apenas do plano global e da névoa distante.
 const trenchCanvas=document.createElement('canvas');trenchCanvas.width=trenchCanvas.height=128;const tg=trenchCanvas.getContext('2d');
 tg.fillStyle='#503b2a';tg.fillRect(0,0,128,128);let tsd=557;const trnd=()=>((tsd=(tsd*16807)%2147483647)/2147483647);
 for(let i=0;i<34;i++){const x=trnd()*128,y=trnd()*128,r=5+trnd()*20,g=tg.createRadialGradient(x,y,1,x,y,r),dark=trnd()>.45;g.addColorStop(0,dark?'rgba(25,22,17,.52)':'rgba(139,100,61,.34)');g.addColorStop(1,'rgba(65,47,31,0)');tg.fillStyle=g;tg.beginPath();tg.ellipse(x,y,r,r*(.35+trnd()*.5),trnd()*Math.PI,0,Math.PI*2);tg.fill()}
 for(let i=0;i<760;i++){const v=trnd();tg.fillStyle=v>.52?`rgba(18,17,14,${.08+trnd()*.20})`:`rgba(180,132,79,${.04+trnd()*.12})`;tg.fillRect(trnd()*128,trnd()*128,1+trnd()*4,1+trnd()*3)}
 for(let i=0;i<9;i++){const x=trnd()*128,y=trnd()*128;tg.strokeStyle=`rgba(28,24,18,${.18+trnd()*.16})`;tg.lineWidth=2+trnd()*2;tg.beginPath();tg.moveTo(x,y);tg.quadraticCurveTo(x+trnd()*24-12,y+trnd()*10-5,x+trnd()*38-19,y+trnd()*16-8);tg.stroke()}
 const trenchTex=new T.CanvasTexture(trenchCanvas);trenchTex.wrapS=trenchTex.wrapT=T.RepeatWrapping;trenchTex.magFilter=T.NearestFilter;trenchTex.minFilter=T.LinearMipmapLinearFilter;trenchTex.generateMipmaps=true;trenchTex.encoding=T.sRGBEncoding;
 const trenchCells=[];MAP.forEach((row,j)=>[...row].forEach((ch,i)=>{if(ch==='t'||ch==='a'||ch==='b'||ch==='d')trenchCells.push([i,j,HT[ch]||0])}));
 if(trenchCells.length){const fg=new T.PlaneGeometry(CS-.035,CS-.035);fg.rotateX(-Math.PI/2);/* Basic mantém a lama colorida mesmo sob iluminação/n névoa forte. */const fm=new T.MeshBasicMaterial({map:trenchTex,color:0xffffff,side:T.DoubleSide,fog:true});const floors=new T.InstancedMesh(fg,fm,trenchCells.length),mx=new T.Matrix4(),q=new T.Quaternion(),scv=new T.Vector3(1,1,1),ccv=new T.Color();
  trenchCells.forEach(([i,j,h],n)=>{q.setFromAxisAngle(new T.Vector3(0,1,0),Math.floor(trnd()*4)*Math.PI/2);mx.compose(new T.Vector3((i+.5)*CS,h+.026,(j+.5)*CS),q,scv);floors.setMatrixAt(n,mx);floors.setColorAt(n,ccv.setScalar(.9+trnd()*.12))});floors.instanceMatrix.needsUpdate=true;if(floors.instanceColor)floors.instanceColor.needsUpdate=true;scene.add(floors)}
 window.TR=[];MAP.forEach((r,j)=>[...r].forEach((c,i)=>{if(c=='t')TR.push([(i+.5)*CS,(j+.5)*CS])}));
 // Poças decorativas transparentes, achatadas e sem colisão/obstrução.
 const pc=document.createElement('canvas');pc.width=pc.height=64;const pg=pc.getContext('2d'),pgr=pg.createRadialGradient(32,32,5,32,32,31);pgr.addColorStop(0,'rgba(35,48,52,.55)');pgr.addColorStop(.68,'rgba(48,59,60,.28)');pgr.addColorStop(1,'rgba(48,59,60,0)');pg.fillStyle=pgr;pg.fillRect(0,0,64,64);const puddleTex=new T.CanvasTexture(pc);let puddles=0;for(let tries=0;tries<260&&puddles<24;tries++){const i=2+(Math.random()*(MW-4)|0),j=2+(Math.random()*(MH-4)|0);if(MAP[j][i]!=='.')continue;const x=(i+.5)*CS,z=(j+.5)*CS,y=hgt(x,z)+.018,m=new T.Mesh(new T.CircleGeometry(.46+Math.random()*.35,12),new T.MeshBasicMaterial({map:puddleTex,transparent:true,opacity:.62,depthWrite:false,side:T.DoubleSide}));m.rotation.x=-Math.PI/2;m.rotation.z=Math.random()*Math.PI;m.scale.set(1.55,.68,1);m.position.set(x,y,z);scene.add(m);puddles++}
 // Sprites originais de ambiente: decoração visual, sem colisão e sem modificar rotas ou cobertura.
 const envLoader=new T.TextureLoader(),envTex={};
 function addEnvSprite(file,x,z,w,h,flat=false,rot=0){
  if(!envTex[file])envTex[file]=envLoader.load('sprites/'+file+'.png',t=>{t.encoding=T.sRGBEncoding;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true},undefined,()=>{});
  const mat=new T.MeshBasicMaterial({map:envTex[file],transparent:true,alphaTest:.12,side:T.DoubleSide,depthWrite:false});
  const m=new T.Mesh(new T.PlaneGeometry(w,h),mat);
  if(flat){m.rotation.x=-Math.PI/2;m.rotation.z=rot;m.position.set(x,hgt(x,z)+.035,z)}
  else{m.position.set(x,hgt(x,z)+h/2,z);m.rotation.y=rot;m.onBeforeRender=(renderer,sc,camera)=>{m.rotation.y=Math.atan2(camera.position.x-m.position.x,camera.position.z-m.position.z)}}
  scene.add(m);return m
 }
 let es=941;const er=()=>((es=(es*16807)%2147483647)/2147483647);
 const land=[];
 for(let j=2;j<MH-2;j++)for(let i=2;i<MW-2;i++)if(MAP[j][i]==='.'&&(i<11||i>MW-12))land.push([i,j]);
 const chosen=[];
 for(let n=0;n<10&&land.length;n++){let best=-1,score=-1;for(let q=0;q<land.length;q++){const [i,j]=land[q],x=(i+.5)*CS,z=(j+.5)*CS;if(TR.some(p=>Math.hypot(p[0]-x,p[1]-z)<5.5))continue;const d=chosen.length?Math.min(...chosen.map(p=>Math.hypot(p[0]-x,p[1]-z))):20;if(d>score){score=d;best=q}}
  if(best<0)break;const [i,j]=land.splice(best,1)[0],x=(i+.5)*CS,z=(j+.5)*CS;chosen.push([x,z]);addEnvSprite(n%3===0?'dead_tree_tall':'dead_tree_slim',x,z,n%3===0?3.8:3.0,n%3===0?5.8:4.7,false,er()*Math.PI*2)}
 for(let n=0;n<7&&land.length;n++){const q=er()*land.length|0,[i,j]=land.splice(q,1)[0],x=(i+.5)*CS,z=(j+.5)*CS;addEnvSprite('tree_stump',x,z,1.9,1.55,false,er()*Math.PI*2)}
 const flats=[];for(let j=3;j<MH-3;j++)for(let i=3;i<MW-3;i++)if(MAP[j][i]==='.'&&er()<.095)flats.push([i,j]);
 for(let n=0;n<Math.min(18,flats.length);n++){const [i,j]=flats[n],x=(i+.5)*CS,z=(j+.5)*CS;const k=n%4;if(k===0)addEnvSprite('cracked_mud',x,z,2.6,2.1,true,er()*Math.PI*2);else if(k===1)addEnvSprite('mossy_rocks',x,z,1.8,1.45,true,er()*Math.PI*2);else if(k===2)addEnvSprite('dry_grass',x,z,1.65,1.8,false,er()*Math.PI*2);else addEnvSprite('wood_debris',x,z,2.1,1.55,true,er()*Math.PI*2)}
 // Chuva visual leve, com geometria reutilizada e sem partículas de impacto.
 const rc=92,ra=new Float32Array(rc*6);weatherOffsets=new Float32Array(rc*2);weatherY=new Float32Array(rc);for(let i=0;i<rc;i++){const x=(Math.random()-.5)*34,z=(Math.random()-.5)*34,y=2+Math.random()*13;weatherOffsets[i*2]=x;weatherOffsets[i*2+1]=z;weatherY[i]=y;const k=i*6;ra[k]=Pl.x+x;ra[k+1]=Pl.y+y;ra[k+2]=Pl.z+z;ra[k+3]=Pl.x+x+.035;ra[k+4]=Pl.y+y+.16;ra[k+5]=Pl.z+z+.035}const rg=new T.BufferGeometry();rg.setAttribute('position',new T.BufferAttribute(ra,3));weatherLines=new T.LineSegments(rg,new T.LineBasicMaterial({color:0xb9c5c5,transparent:true,opacity:.19,depthWrite:false}));scene.add(weatherLines);
 for(let i=0;i<140;i++){const m=new T.Mesh(new T.BoxGeometry(1,1,1),new T.MeshBasicMaterial());m.visible=false;scene.add(m);pool.push(m)}
 [[12,5],[36,5],[12,MH-6],[36,MH-6]].forEach(([i,j])=>{const m=new T.Mesh(new T.BoxGeometry(.7,.45,.5),new T.MeshLambertMaterial({color:0x5a6a3a})),c=new T.Mesh(new T.BoxGeometry(.5,.1,.1),new T.MeshBasicMaterial({color:0xdd2222}));c.position.set(0,.26,0);m.add(c);
  const p=TR.reduce((a,b)=>Math.hypot(b[0]-(i+.5)*CS,b[1]-(j+.5)*CS)<Math.hypot(a[0]-(i+.5)*CS,a[1]-(j+.5)*CS)?b:a);m.position.set(p[0],.25,p[1]);m.userData={t:0};scene.add(m);crates.push(m)});
 window.fl=new T.Mesh(new T.PlaneGeometry(.35,.35),new T.MeshBasicMaterial({color:0xffcc44,transparent:true,blending:T.AdditiveBlending,side:T.DoubleSide,depthWrite:false}));fl.visible=false;scene.add(fl);
 window.fl2=new T.PointLight(0xffaa44,2,9);scene.add(fl2);fl2.visible=false;
 window.lt=new T.PointLight(0xffffff,0,60);scene.add(lt)}
function init(){ren=new T.WebGLRenderer({antialias:false});ren.setPixelRatio(Math.min(devicePixelRatio,1.5));document.body.prepend(ren.domElement);scene=new T.Scene();cam=new T.PerspectiveCamera(75,1,.03,150);cam.rotation.order='YXZ';scene.add(cam);
 holder=new T.Group();cam.add(holder);buildWorld();onresize();addEventListener('resize',onresize);loop();inited=true}
function onresize(){if(previewActive){resizePreview();return}ren.setSize(innerWidth,innerHeight);cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix()}
function spawnPos(avoid,half){let best,bd=-1;const L=TR.filter(c=>half==null||(half?c[1]>MH*CS/2:c[1]<MH*CS/2));for(let i=0;i<14;i++){const c=L[Math.random()*L.length|0],d=Math.min(99,...avoid.map(a=>Math.hypot(a.x-c[0],a.z-c[1])));if(d>bd){bd=d;best=c}}return best}
/* ========== LOADOUT / ARMAS TaCZ ========== */
const gunsOf=t=>Object.values(TZ.idx).filter(g=>t?g.type=='pistol':g.type!='pistol').sort((a,b)=>a.type.localeCompare(b.type)||a.name.localeCompare(b.name));
const TN={rifle:'Fuzil',smg:'SMG',sniper:'Sniper',dmr:'DMR',mg:'Metralhadora',shotgun:'Escopeta',pistol:'Pistola',rpg:'Lançador'};
async function equip(i){const l=cfg.ld[i?'s':'p'];await TZ.load(l.id);if(AC)await TZ.snd(l.id,AC);const g=TZ.g[l.id],sk=await getSkin(SKINS_DB.find(s=>s.id==cfg.skin)||SKINS_DB[0]);
 if(WS[i])holder.remove(WS[i].rig.root);const rig=new TZ.Rig(g.geo,g.tex,g.anim);TZ.mount(rig,l.id,l.att,side=>TZ.makeArm(sk,side));
 rig.onSnd=n=>TZ.play(AC,n,.9);const st=TZ.stats(l.id,l.att);rig.root.visible=false;holder.add(rig.root);WS[i]={id:l.id,st,rig,sel:l.att,a:st.mag,r:st.mag*4,mode:0,zi:0,aimK:0};
}
async function equipAll(){await Promise.all([equip(0),equip(1)]);const gs=await getSkin(SKINS_DB.find(s=>s.id==cfg.skin)||SKINS_DB[0]);makeGrenadeView(gs);cur=0;WS.forEach((w,i)=>w.rig.root.visible=i==cur);setW(0,1)}
function setW(i,f){if(!f&&(i==cur||Pl.dead||!WS[i]))return;if(Pl.act&&Pl.act.n=='grenade')return;if(aimOn)aimOn=false;WS[cur].rig.root.visible=false;cur=i;const w=G();w.rig.root.visible=true;Pl.burst=0;
 const l=w.rig.play('draw');Pl.act={n:'draw',w,t:0,d:w.st.draw+.12};if(l===0)Pl.act.fb=1;TZ.play(AC,w.st&&TZ.idx[w.id].snd.draw);$('#bS').hidden=false;$('#dot').hidden=true}
function endAct(){const a=Pl.act;Pl.act=null;if(a&&a.n=='bolt'){}}
function reload(){const w=G();if(!w||Pl.act||Pl.dead||w.a>=w.st.mag||w.r<=0)return;aimOn=false;const s=w.st,man=s.rl.type=='manual';
 if(man){startManual(w);return}const emp=w.a<=0,n=emp?'reload_empty':'reload_tactical',L=w.rig.play(n),fd=(s.rl.feed||{})[emp?'empty':'tactical']||1.5,cd=(s.rl.cooldown||{})[emp?'empty':'tactical']||2;
 Pl.act={n:'rl',w,t:0,d:Math.max(L,cd),feed:fd,emp,fb:!L}}
function startManual(w){const L=w.rig.play('reload_intro');Pl.act={n:'rm',w,t:0,d:L||.5,ph:'i'}}
function actUpdate(dt){const a=Pl.act;if(!a)return;a.t+=dt;const w=a.w;
 if(a.n=='rl'){if(!a.fed&&a.t>=a.feed){a.fed=1;const k=Math.min(w.st.mag+(a.emp?0:1)-w.a,w.r);w.a+=k;w.r-=k}if(a.t>=a.d){endAct()}}
 else if(a.n=='rm'){if(a.t>=a.d){if(a.ph=='e'){endAct();return}if(a.ph=='l'){if(w.r>0&&w.a<w.st.mag){w.a++;w.r--}}
   if(w.a<w.st.mag&&w.r>0&&!a.stop){a.ph='l';const L=w.rig.play('reload_loop');a.d=L||.45;a.t=0}else{a.ph='e';const L=w.rig.play('reload_end');a.d=L||.3;a.t=0}}}
 else if(a.n=='grenade'){const p=Math.min(1,a.t/a.d),up=Math.min(1,p/.28),open=Math.max(0,Math.min(1,(p-.28)/.25)),throwT=Math.max(0,Math.min(1,(p-.58)/.25)),ease=x=>x*x*(3-2*x);
  if(grenadeView){const q=ease(up),o=ease(open),th=ease(throwT);grenadeView.root.visible=true;grenadeView.root.position.set(.02+th*.34,-.08-q*.12+th*.2,-.05-th*.18);grenadeView.root.rotation.set(-.08+th*.45,.08+th*.38,-.16-th*.65);grenadeView.model.position.set(.22+o*.06,-.2+o*.08-th*.16,-.62+th*.2);grenadeView.model.rotation.set(.28-o*.3+th*.4,.15+o*.25,-.3+o*.25-th*.65);grenadeView.right.rotation.set(.12-th*.55,0,-.32-th*.55);grenadeView.left.visible=p>.2&&p<.68;grenadeView.left.rotation.set(.08+o*.5,0,.42-o*.9);const lever=grenadeView.model.userData.lever,pin=grenadeView.model.userData.pin;if(lever)lever.rotation.z=-o*.9;if(pin){pin.position.set(-o*.08,o*.18,o*.03);pin.rotation.z=o*1.5}}
  if(!a.thrown&&p>=.68){a.thrown=true;Pl.gr=Math.max(0,Pl.gr-1);const d=V(0,.18,-1).applyQuaternion(cam.quaternion).normalize();throwGrenade(0,cam.position.clone().addScaledVector(d,.62),d,13);if(grenadeView&&grenadeView.model.userData.pin)grenadeView.model.userData.pin.visible=false;tone(180,.09,.16,'square');feed('Granada lançada · '+Pl.gr+' restante(s)')}
  if(a.t>=a.d){if(grenadeView)grenadeView.root.visible=false;endAct();if(G()){const ww=G(),L=ww.rig.play('draw');Pl.act={n:'draw',w:ww,t:0,d:Math.max(.22,L||0),fb:!L}}}}
 else if(a.n=='bolt'||a.n=='draw'||a.n=='insp'){if(a.t>=a.d){if(a.n=='insp')w.rig.cur=null;endAct()}}}
function inspect(){const w=G();if(Pl.act||Pl.dead||!w)return;aimOn=false;const n=w.a<=0&&w.rig.an.inspect_empty?'inspect_empty':'inspect',L=w.rig.play(n);Pl.act={n:'insp',w,t:0,d:L||2,fb:!L}}
function toggleMode(){const w=G();if(!w||w.st.modes.length<2)return;w.mode=(w.mode+1)%w.st.modes.length;tone(900,.05,.1);feed('MODO: '+w.st.modes[w.mode].toUpperCase())}
function cycleZoom(){const w=G();if(w&&w.st.zoom.length>1)w.zi=(w.zi+1)%w.st.zoom.length}
const aimInfo=w=>{const z=w.st.zoom[w.zi%w.st.zoom.length],sc=TZ.att[w.sel.scope];return{z,full:!!sc&&sc.scope!==false&&z>=2.4,dot:!!sc&&z<2.4}};
/* ========== TIRO / BALISTICA ========== */
const DK=3.2;
function recoilKick(w){const s=w.st,k=Pl.eyeCrouch?.6:1,ar=1-aimT*.35,p=s.rpk*s.rp*D2R*1.1*k*ar,y=(Math.random()-.5)*2*s.rpy*s.ry*D2R*.9*ar;Pl.pitch+=p;Pl.rec+=p*.55;Pl.yaw+=y;punch=Math.min(1,punch+.6);Pl.shake=Math.max(Pl.shake,.012*(w.st.dmg>12?2:1))}
function fire(){const w=G();if(!w||Pl.dead||!run||Pl.act||Pl.fcd>0||sprint)return;if(w.a<=0){if(Pl.dryT<=0||!Pl.dryT){tone(300,.05,.15);Pl.dryT=.3}if(w.r>0)reload();return}
 const s=w.st,mode=s.modes[w.mode%s.modes.length];w.a--;Pl.fcd=mode=='burst'&&s.burst?60/(s.burst.bpm||900):60/s.rpm;if(mode=='burst'&&s.burst){Pl.burst++;if(Pl.burst>=s.burst.count){Pl.burst=0;Pl.fcd=Math.max(Pl.fcd,s.burst.min_interval||.3)}}
 const sil=s.silenced,sn=TZ.idx[w.id].snd;TZ.play(AC,sil&&sn.silence?sn.silence:sn.shoot,sil?.6:1,.97+Math.random()*.06)||snd(.16,.6,1400);
 w.rig.play('shoot');const moving=mvAmt>.1,ia=aimT>.85?s.inac.aim:Pl.eyeCrouch?s.inac.sneak:moving?s.inac.move:s.inac.stand,sp=(ia*.5+bloom)*D2R+(s.pellets>1?.035:0);
 for(let n=0;n<s.pellets;n++){const e=new T.Euler((Math.random()-.5)*2*sp,(Math.random()-.5)*2*sp,0,'YXZ'),d=V(0,0,-1).applyEuler(e).applyQuaternion(cam.quaternion);newBullet(cam.position.clone().addScaledVector(d,.5),d,s,0,w)}
 bloom=Math.min(.05,bloom+.0035);recoilKick(w);if(!sil){flashT=.05}
 const sh=w.rig.shell&&s.type!='shotgun'||w.rig.shell;if(sh){const p=w.rig.root.localToWorld(w.rig.shell.clone()),r=V(Math.cos(Pl.yaw),0,-Math.sin(Pl.yaw));spawn(p,r.multiplyScalar(2.2).add(V(0,2.4,0)).add(rv(.6)),0xd4a017,1.4,.035,12,.4)}
 if(s.bolt=='manual_action'&&w.a>=0){const L=w.rig.play('bolt');Pl.act={n:'bolt',w,t:0,d:Math.max(L,s.boltT),delay:.25}; if(aimOn&&aimInfo(w).full){}}
 else if(w.a<=0&&w.r>0)setTimeout(()=>{if(!Pl.act&&G()==w)reload()},400)}
let flashT=0;
function newBullet(p,d,s,own,w,mulD=1,spd){const m=new T.Mesh(new T.BoxGeometry(.012,.012,.7),new T.MeshBasicMaterial({color:own?0xff9a60:(parseInt((TZ.idx[w.id].tr||'#ffd080').slice(1),16)),transparent:true,opacity:.9}));m.position.copy(p);scene.add(m);
 const sp=spd||s.speed;bul.push({p:p.clone(),v:d.clone().multiplyScalar(sp),s,own,m,pierce:s.pierce,mulD,tr:0,o0:p.clone(),dm:1,w})}
function stepBullet(b,dt,i){const L=b.v.length()*dt,steps=Math.max(1,Math.ceil(L/1.5)),sd=dt/steps;
 for(let k=0;k<steps;k++){b.v.y-=b.s.grav*20*sd;const sl=b.v.length()*sd,d=b.v.clone().normalize(),o=b.p.clone();
  if(b.own==0){const r=rayWorld(o,d,sl),bh=hitBots(o,d,r);if(bh){const dist=b.tr+bh.dist;b.p.addScaledVector(d,bh.dist);botHit(bh.bot,b,dist,bh.part=='head',b.p);if(--b.pierce<=0)return die(b,i);b.dm*=.6;b.p.addScaledVector(d,.5);continue}
   if(r<sl){b.p.addScaledVector(d,r);if(wallHit(b,d))b.p.addScaledVector(d,.35),b.dm*=.55;else return die(b,i);continue}}
  else{const r=rayWorld(o,d,sl),ph=hitPlayer(o,d,Math.min(r,sl));if(ph){hurt(b.s.dmgAt(b.tr)*b.mulD*b.dm*DK*.6,b.o0,ph==2);return die(b,i)}
   if(r<sl){b.p.addScaledVector(d,r);wallHit(b,d,1);return die(b,i)}
   const dd=o.distanceTo(V(Pl.x,Pl.y+1,Pl.z));if(dd<2.2&&!b.wz){b.wz=1;sup=Math.min(1,sup+.35);snd(.1,.25,4000)}}
  b.p.addScaledVector(d,sl);b.tr+=sl;if(b.tr>b.s.life*b.s.speed*1.5||b.p.y<-.5)return die(b,i)}
 b.m.position.copy(b.p);b.m.lookAt(b.p.clone().add(b.v));return false}
function die(b,i){scene.remove(b.m);b.m.geometry.dispose();bul.splice(bul.indexOf(b),1);return true}
function rayWorld(o,d,range){for(let t=0;t<range;t+=.2){const x=o.x+d.x*t,y=o.y+d.y*t,z=o.z+d.z*t;if(y<0||hgt(x,z)>y)return t}return range}
const rc=new T.Raycaster();
function hitBots(o,d,range){rc.set(o,d);rc.far=range;const h=rc.intersectObjects(bots.filter(b=>!b.dead).map(b=>b.g),true)[0];if(!h)return null;let g=h.object;while(g.parent&&!g.p)g=g.parent;return{dist:h.distance,bot:bots.find(b=>b.g==g),part:h.object.userData.part}}
function hitPlayer(o,d,range){const hh=Pl.eyeCrouch?1.2:1.75;for(let t=0;t<=range;t+=.35){const x=o.x+d.x*t-Pl.x,y=o.y+d.y*t-Pl.y,z=o.z+d.z*t-Pl.z;if(Math.hypot(x,z)<.4&&y>0&&y<hh)return y>hh-.3?2:1}return 0}
function wallHit(b,d,en){const p=b.p,c=cellC(p.x,p.z),pen=!en&&(c=='s'||c=='w'||c=='x'||c=='p')&&(b.s.pierce>1||b.s.dmg>=14||b.s.pellets==1&&b.s.dmg>=9&&c!='s');
 const col=c=='s'?0x8a7a55:c=='B'||c=='#'||c=='h'?0x999999:0x6e5b3d;burst(p,col,6,3.2,.05);decal(p,d);smoke(p,1,.4,0x888888);if(b.s.expl)explode(p,b.s.expl.radius||4,(b.s.expl.damage||10)*DK,0);else if(!pen)snd(.05,.2,2500);return pen}
function botHit(bt,b,dist,head,p){let d=b.s.dmgAt(dist)*b.dm*DK*(head?b.s.hs:1);if(b.s.expl){explode(p,b.s.expl.radius||4,(b.s.expl.damage||10)*DK,0);return}damageBot(bt,d,head,p,b.v)}
function damageBot(bt,d,head,p,vel){bt.hp-=d;bt.alert=6;bt.stun=.25;burst(p,0xaa0000,head?16:9,4);if(vel){bt.kx=vel.x*.004;bt.kz=vel.z*.004}tone(head?1400:900,.06,.12,'triangle');hit(head?2:1);
 if(bt.hp<=0&&!bt.dead){bt.dead=true;bt.rt=5;bt.g.rotation.x=-1.5;Pl.k++;tone(500,.2,.14,'sine');feed((head?'☠ HEADSHOT — ':'')+'Soldado inimigo eliminado');if(head){tscale=.3;tsT=.35}if(Math.random()<.12)setTimeout(()=>feed(MEME[Math.random()*MEME.length|0]),1500)}}
const MEME=['"É SÓ UM ARRANHÃO" — Soldado Pablo','Sargento: "ÀS ARMAS, SEUS SOLDADOS DE LATA"','Mensagem do QG: "avancem" (de novo)','"Natal vai acabar antes da guerra"','Chuva de lama detectada','Alguém esqueceu de fechar o portão da trincheira'];
function hurt(d,from,head){if(Pl.dead)return;const ab=Math.min(Pl.ar,d*.6);Pl.ar-=ab;Pl.hp-=d-ab;Pl.shake=.07;punch=1;const e=$('#dmg');e.style.opacity=1;setTimeout(()=>e.style.opacity=0,250);snd(.1,.5,700);if(from){const a=Math.atan2(from.x-Pl.x,from.z-Pl.z);Pl.yaw+=Math.sin(a-Pl.yaw)*.02}
 if(Pl.hp<=0){Pl.hp=0;Pl.dead=true;Pl.d++;Pl.rt=3.5;aimOn=false;Pl.act=null;if(grenadeView)grenadeView.root.visible=false;$('#msg').textContent='VOCÊ MORREU';$('#msg').classList.add('death-black');tone(620,.42,.025,'sine')}}
function explode(p,r,dmg,own){burst(p,0xff9a30,24,9,.1);smoke(p,16,3,0x555555);for(let i=0;i<10;i++)spawn(p,rv(8).add(V(0,5,0)),0x5b4a33,1.2,.12);lt.position.copy(p);lt.color.set(0xffaa55);lt.intensity=4;lt.userData.t=.15;snd(.7,1,500);snd(1.2,.7,200);
 const dp=Math.hypot(p.x-Pl.x,p.y-Pl.y,p.z-Pl.z);Pl.shake=Math.max(Pl.shake,Math.min(.25,1.4/(dp+1)));if(dp<r&&!Pl.dead)hurt(dmg*(1-dp/r),p);
 bots.forEach(b=>{if(b.dead)return;const d=Math.hypot(b.x-p.x,b.y+1-p.y,b.z-p.z);if(d<r)damageBot(b,dmg*(1-d/r),false,V(b.x,b.y+1,b.z),V(b.x-p.x,0,b.z-p.z).multiplyScalar(30))})}
/* Granada low-poly com corpo, alavanca e pino separados (geometria reutilizada). */
const GMAT={body:new T.MeshLambertMaterial({color:0x526044}),dark:new T.MeshLambertMaterial({color:0x28342a}),metal:new T.MeshLambertMaterial({color:0x9b9d91}),mark:new T.MeshLambertMaterial({color:0x78805b})};
const GGEO={body:new T.CylinderGeometry(.105,.12,.28,8,1),cap:new T.CylinderGeometry(.075,.09,.055,8),neck:new T.CylinderGeometry(.045,.05,.07,8),band:new T.TorusGeometry(.108,.012,4,8),spoon:new T.BoxGeometry(.045,.29,.025),pinBar:new T.CylinderGeometry(.009,.009,.12,6),ring:new T.TorusGeometry(.035,.006,4,10)};
function makeGrenadeModel(scale=1){const root=new T.Group(),body=new T.Mesh(GGEO.body,GMAT.body),cap=new T.Mesh(GGEO.cap,GMAT.dark),neck=new T.Mesh(GGEO.neck,GMAT.metal),band=new T.Mesh(GGEO.band,GMAT.dark),lever=new T.Group(),spoon=new T.Mesh(GGEO.spoon,GMAT.metal),pin=new T.Group(),pinBar=new T.Mesh(GGEO.pinBar,GMAT.metal),ring=new T.Mesh(GGEO.ring,GMAT.metal);
 body.position.y=-.015;cap.position.y=.155;neck.position.y=.205;band.rotation.x=Math.PI/2;band.position.y=-.09;
 spoon.position.set(.105,-.015,0);lever.add(spoon);lever.position.set(0,.08,0);
 pinBar.rotation.z=Math.PI/2;pinBar.position.set(.055,.16,.035);ring.position.set(.105,.16,.035);ring.rotation.y=.3;pin.add(pinBar,ring);
 root.add(body,cap,neck,band,lever,pin);root.scale.setScalar(scale);root.userData={lever,pin,spoon};return root}
function makeGrenadeView(sk){if(!holder)return;if(grenadeView)holder.remove(grenadeView.root);const root=new T.Group(),model=makeGrenadeModel(1.22),aw=sk&&sk.s.slim?3:4;
 const makeArm=(side)=>{const g=new T.Group(),u=side?[40,16,40,32]:[32,48,48,48],base=new T.Mesh(box(aw,12,4,u[0],u[1]),sk?sk.m:new T.MeshLambertMaterial({color:0xb17b56})),over=new T.Mesh(box(aw,12,4,u[2],u[3],1),sk?sk.m2:new T.MeshLambertMaterial({color:0x000000,transparent:true,opacity:0}));g.add(base,over);g.scale.setScalar(1);return g};
 const right=makeArm(1),left=makeArm(0);right.position.set(.36,-.43,-.5);right.rotation.z=-.32;right.rotation.x=.12;left.position.set(-.09,-.47,-.48);left.rotation.z=.42;left.rotation.x=.08;
 model.position.set(.22,-.2,-.62);model.rotation.set(.28,.15,-.3);root.add(right,left,model);root.visible=false;holder.add(root);grenadeView={root,model,right,left};grenadeViewSkin=sk}
function throwGrenade(own,from,dir,spd){const m=makeGrenadeModel(.82);if(m.userData.pin)m.userData.pin.visible=false;if(m.userData.lever)m.userData.lever.rotation.z=-.9;scene.add(m);gren.push({m,p:from.clone(),v:dir.clone().multiplyScalar(spd),t:2.4,own});m.position.copy(from)}
function grenade(){if(Pl.gr<=0||Pl.dead||!run||Pl.act||!grenadeView)return;aimOn=false;firing=false;Pl.burst=0;const pin=grenadeView.model.userData.pin,lever=grenadeView.model.userData.lever;if(pin){pin.visible=true;pin.position.set(0,0,0);pin.rotation.set(0,0,0)}if(lever)lever.rotation.set(0,0,0);grenadeView.left.visible=true;Pl.act={n:'grenade',w:G(),t:0,d:1.22,thrown:false};tone(260,.07,.11,'triangle')}
function updGren(dt){for(let i=gren.length-1;i>=0;i--){const g=gren[i];g.t-=dt;g.v.y-=14*dt;const n=g.p.clone().addScaledVector(g.v,dt);
 if(hgt(n.x,n.z)>n.y-.05){if(hgt(n.x,g.p.z)>n.y-.05)g.v.x*=-.45;if(hgt(g.p.x,n.z)>n.y-.05)g.v.z*=-.45;if(hgt(g.p.x,g.p.z)<=g.p.y-.05&&n.y<=hgt(n.x,n.z)){n.y=hgt(n.x,n.z)+.05;g.v.y*=-.35;g.v.x*=.7;g.v.z*=.7}else n.copy(g.p)}
 g.p.copy(n);g.m.position.copy(g.p);g.m.rotation.x+=dt*8;g.m.rotation.z+=dt*4;if(g.t<=0){scene.remove(g.m);gren.splice(i,1);explode(g.p,7,150,g.own)}}}
/* ========== BOTS ========== */
const BG=()=>{const L=Object.values(TZ.idx).filter(g=>!['rpg','mg'].includes(g.type));return L[Math.random()*L.length|0]};
async function makeBots(){bots.forEach(b=>scene.remove(b.g));bots.length=0;
 for(let i=0;i<cfg.bots;i++){const s=SKINS_DB[Math.random()*SKINS_DB.length|0],sk=await getSkin(s),g=makeChar(sk),gm=BG(),st=TZ.stats(gm.id,{});
  const gun=new T.Mesh(new T.BoxGeometry(.06,.08,.55),new T.MeshLambertMaterial({color:0x222222}));gun.position.set(-.05,-.5,.25);g.p.ra.add(gun);scene.add(g);
  const b={g,gm,st,x:0,y:0,z:0,vy:0,hp:100,dead:false,rt:0,yaw:0,cd:1,t:Math.random()*9,sd:Math.random()<.5?1:-1,alert:0,on:true,pt:0,wp:[],stun:0,kx:0,kz:0,gt:6+Math.random()*10,sk:Math.random()*.8+.6};respawnBot(b);bots.push(b)}}
function respawnBot(b){const p=spawnPos([Pl,...bots.filter(x=>x!=b)],1);b.x=p[0];b.z=p[1];b.y=0;b.hp=100;b.dead=false;b.g.rotation.x=0;b.g.visible=true;b.wp=[];b.pt=0}
const los=(a,b)=>{const ea=a.y+1.5,eb=b.y+1.5,n=Math.hypot(b.x-a.x,b.z-a.z)/.5;for(let i=1;i<n;i++){const u=i/n;if(hgt(a.x+(b.x-a.x)*u,a.z+(b.z-a.z)*u)>ea+(eb-ea)*u)return false}return true};
function botShoot(b,dist){const e=V(b.x,b.y+1.4,b.z).add(V(Math.sin(b.yaw),0,Math.cos(b.yaw)).multiplyScalar(.6)),t=V(Pl.x,Pl.y+(Pl.eyeCrouch?.8:1.25),Pl.z),d=t.sub(e).normalize(),er=(.045+dist*.0016)/b.sk;
 d.x+=(Math.random()-.5)*er;d.y+=(Math.random()-.5)*er;d.z+=(Math.random()-.5)*er;d.normalize();newBullet(e,d,b.st,1,{id:b.gm.id},.75,Math.min(b.st.speed,140));snd(.12,Math.max(.04,.5-dist*.02),1200)}
/* ========== LOOP ========== */
function updateWeather(dt){if(!weatherLines||!weatherOffsets||!weatherY)return;const a=weatherLines.geometry.attributes.position.array;for(let i=0;i<weatherY.length;i++){weatherY[i]-=dt*8.5;if(weatherY[i]<.8)weatherY[i]=9+Math.random()*7;const k=i*6,x=Pl.x+weatherOffsets[i*2],z=Pl.z+weatherOffsets[i*2+1],y=Pl.y+weatherY[i];a[k]=x;a[k+1]=y;a[k+2]=z;a[k+3]=x+.035;a[k+4]=y+.16;a[k+5]=z+.035}weatherLines.geometry.attributes.position.needsUpdate=true}
function update(dt){Pl.fcd-=dt;Pl.dryT=(Pl.dryT||0)-dt;bt+=dt;const w=G();
 if(firing&&w&&w.st.modes[w.mode%w.st.modes.length]=='auto')fire();if(firing&&w&&w.st.modes[w.mode%w.st.modes.length]=='burst'&&Pl.burst>0)fire();
 if(Pl.act&&Pl.act.n=='rm'&&firing)Pl.act.stop=1;
 Pl.eyeCrouch=crouch&&!sprint;const te=Pl.eyeCrouch?1.12:1.62;Pl.eye+=(te-Pl.eye)*Math.min(1,dt*10);
 if(Pl.dead){Pl.rt-=dt;camBob+=(0-camBob)*Math.min(1,dt*8);cam.position.y=Math.max(Pl.y+.3,cam.position.y-dt*2);if(Pl.rt<=0){const p=spawnPos(bots,0);Object.assign(Pl,{x:p[0],z:p[1],y:0,hp:100,ar:50,gr:2,dead:false,st:100});WS.forEach(q=>{q.a=q.st.mag;q.r=q.st.mag*4});$('#msg').textContent='';$('#msg').classList.remove('death-black');setW(0,1)}}
 else{let mx=mv.x+(keys.d?1:0)-(keys.a?1:0),my=mv.y+(keys.w?1:0)-(keys.s?1:0);const l=Math.hypot(mx,my);if(l>1){mx/=l;my/=l}mvAmt=Math.min(1,l);
  const want=(keys.sh||sprintBtn)&&my>.3&&Pl.st>5&&!aimOn&&!Pl.eyeCrouch&&!(Pl.act&&Pl.act.n=='rl');sprint=!!want;Pl.st=Math.max(0,Math.min(100,Pl.st+(sprint?-22:14)*dt));
  const ws=w?w.st:{w:3,mv:{}},mvm=1+(ws.mv.base||0)+(aimOn?ws.mv.aim||-.2:0)+(Pl.act&&Pl.act.n=='rl'?ws.mv.reload||-.15:0)-Math.min(.4,ws.w*.015),spd=(sprint?7.4:Pl.eyeCrouch?2.6:aimOn?2.8:5)*mvm*(1-sup*.2)*(Pl.dryS||1)*dt,sy=Math.sin(Pl.yaw),cy=Math.cos(Pl.yaw);
  moveE(Pl,(-sy*my+cy*mx)*spd,(-cy*my-sy*mx)*spd,.35);if(keys.sp&&Pl.on){Pl.vy=6.5}grav(Pl,dt);
  walkT+=dt*(sprint?12:8)*mvAmt;const bobTarget=mvAmt*(sprint?.058:.026);camBob+=(bobTarget-camBob)*Math.min(1,dt*8);
  const r=Math.min(Pl.rec,dt*3);Pl.pitch-=r;Pl.rec-=r;Pl.pitch=Math.max(-1.5,Math.min(1.5,Pl.pitch));
  Pl.shake=Math.max(0,Pl.shake-dt*.25);const sh=Pl.shake*(Math.random()-.5);
  cam.position.set(Pl.x,Pl.y+Pl.eye+Math.sin(walkT*2)*camBob*(sprint?1:.58),Pl.z);cam.rotation.set(Pl.pitch+sh,Pl.yaw+sh*.7,sh*2+Math.sin(walkT)*camBob*.11)}
 updateWeather(dt);sup=Math.max(0,sup-dt*.4);bloom=Math.max(0,bloom-dt*.05);punch=Math.max(0,punch-dt*7);
 crates.forEach(c=>{c.rotation.y+=dt;if(c.userData.t>0){c.userData.t-=dt;c.visible=c.userData.t<=0}else if(!Pl.dead&&Math.hypot(c.position.x-Pl.x,c.position.z-Pl.z)<1.3){Pl.hp=Math.min(100,Pl.hp+35);Pl.ar=100;Pl.gr=Math.min(4,Pl.gr+2);WS.forEach(q=>q&&(q.r=q.st.mag*5));c.userData.t=25;c.visible=false;feed('Suprimentos coletados: vida, colete, munição e granadas');tone(660,.12,.12,'sine')}});
 if(lt.intensity>0){lt.userData.t-=dt;lt.intensity=Math.max(0,lt.userData.t*20)}
 /* artilharia */
 artT-=dt;if(artT<=0&&run&&!Pl.dead){artT=22+Math.random()*20;feed('⚠ ARTILHARIA!');tone(1400,1.1,.06,'sine');const tgt=V(Pl.x+(Math.random()-.5)*34,0,Pl.z+(Math.random()-.5)*34);tgt.x=Math.max(3,Math.min(MW*CS-3,tgt.x));tgt.z=Math.max(3,Math.min(MH*CS-3,tgt.z));tgt.y=hgt(tgt.x,tgt.z);for(let i=0;i<4;i++)setTimeout(()=>{if(run){const q=tgt.clone().add(V((Math.random()-.5)*7,0,(Math.random()-.5)*7));q.y=hgt(q.x,q.z)+.1;explode(q,6,90,0)}},1300+i*450)}
 /* viewmodel */
 if(w){const r=w.rig,a=Pl.act,s=w.st;aimT+=((aimOn&&!sprint&&!(a&&a.n!='bolt'&&a.n!='draw'))?1:-1)*dt/Math.max(.1,s.aim);aimT=Math.max(0,Math.min(1,aimT));
  const ai=aimInfo(w),tf=75/ (aimT>0?1:1);let z=1+(ai.z-1)*aimT;const fov=2*Math.atan(Math.tan(37.5*D2R)/z)/D2R+punch*1.5;cam.fov+=(fov-cam.fov)*Math.min(1,dt*14);cam.updateProjectionMatrix();
  const grenadeAct=!!(a&&a.n=='grenade'),full=ai.full&&aimT>.92&&!grenadeAct,scopeEl=$('#scope');scopeEl.hidden=!full;scopeEl.dataset.sight=full?(w.sel.scope||'default'):'default';scopeEl.classList.remove('model-reticle');holder.visible=!full;$('#dot').hidden=!(aimT>.8&&ai.dot&&!full);$('#cross').style.opacity=aimT>.3?0:1;
  r.root.visible=!grenadeAct;if(grenadeView)grenadeView.root.visible=grenadeAct;
  const off=r.idle.clone().multiplyScalar(-1).lerp(r.iron.clone().multiplyScalar(-1),aimT);r.root.position.copy(off);
  bobT+=dt*(sprint?10:7)*mvAmt;let px=Math.sin(bobT)*.006*mvAmt*(1-aimT*.8),py=Math.abs(Math.cos(bobT))*.008*mvAmt*(1-aimT*.8),pz=0,rx=0,ry=0,rz=0;
  const spT=sprint?1:0;w.sp=(w.sp||0)+(spT-(w.sp||0))*Math.min(1,dt*9);rx+=w.sp*.5;ry+=w.sp*.45;py-=w.sp*.08;px+=w.sp*.05;
  if(a){const p=a.d?Math.min(a.t/a.d,1):1;if(a.fb){const sn=Math.sin(Math.PI*p);if(a.n=='draw'){py-=.45*(1-p);rx-=1*(1-p)}else if(a.n=='rl'){rx+=.5*sn;rz+=.4*sn;py-=.12*sn}else if(a.n=='insp'){ry+=sn*1.3;rz+=Math.sin(6.28*p)*.4}}}
  r.update(dt);holder.position.set(px,py,pz+punch*.012);holder.rotation.set(rx+punch*.012,ry,rz);actUpdate(dt);
  if(r.cur===null&&a&&(a.n=='insp')&&a.fb===undefined){}
  flashT-=dt;const fo=flashT>0&&holder.visible&&!full&&!s.silenced;fl.visible=fl2.visible=fo;if(fo&&r.flash){const m=r.root.localToWorld(r.flash.clone());fl.position.copy(m);fl.quaternion.copy(cam.quaternion);fl.rotateZ(Math.random()*6);fl2.position.copy(m);if(Math.random()<.6)smoke(m,1,.8,0x999999)}
  const ls=r.atts&&r.atts.laser;if(ls){if(!w.lz){w.lz=new T.Mesh(new T.SphereGeometry(.04,6,6),new T.MeshBasicMaterial({color:0xff2222,depthTest:false}));scene.add(w.lz)}const d=V(0,0,-1).applyQuaternion(cam.quaternion),o=cam.position;w.lz.position.copy(o).addScaledVector(d,rayWorld(o,d,60)-.05);w.lz.visible=holder.visible&&!full&&cur==WS.indexOf(w)}else if(w.lz)w.lz.visible=false;
  $('#am').innerHTML=s.name+' ['+s.modes[w.mode%s.modes.length].toUpperCase()+']<br>'+w.a+' / '+w.r+'<br><span style="font-size:13px">🛡'+Math.ceil(Pl.ar)+' 💣'+Pl.gr+(ai.z>1.3?' 🔍'+ai.z.toFixed(1)+'x':'')+'</span>'}
 $('#stam i').style.width=Pl.st+'%';
 for(const b of bots){if(b.dead){b.rt-=dt;b.g.position.set(b.x,b.y+.3,b.z);if(b.rt<=0)respawnBot(b);continue}
  const dx=Pl.x-b.x,dz=Pl.z-b.z,dist=Math.hypot(dx,dz);b.alert-=dt;b.stun-=dt;let mvs=0;if(b.kx||b.kz){moveE(b,b.kx,b.kz,.4);b.kx*=.8;b.kz*=.8}
  const see=!Pl.dead&&dist<46&&los(b,{x:Pl.x,y:Pl.y+(Pl.eyeCrouch?-.4:0),z:Pl.z});b.gt-=dt;
  if(see&&b.stun<=0){b.alert=5;const ty=Math.atan2(dx,dz);let d=ty-b.yaw;d=Math.atan2(Math.sin(d),Math.cos(d));b.yaw+=d*Math.min(1,dt*8);const fw=dist>16?1:dist<5?-1:0,sp=2.7*dt*(b.hp<30?.5:1);moveE(b,(Math.sin(b.yaw)*fw+Math.cos(b.yaw)*b.sd)*sp,(Math.cos(b.yaw)*fw-Math.sin(b.yaw)*b.sd)*sp,.4);mvs=1;
   if(Math.random()<dt*.6)b.sd*=-1;b.cd-=dt;if(b.cd<=0){const n=b.st.modes.includes('auto')?2+(Math.random()*3|0):1;b.cd=.5+Math.random()*.8+60/b.st.rpm*n;for(let k=0;k<n;k++)setTimeout(()=>{if(!b.dead&&run&&!Pl.dead)botShoot(b,dist)},k*60000/b.st.rpm)}
   if(b.gt<=0&&dist>9&&dist<26){b.gt=9+Math.random()*12;const dd=V(dx,0,dz).normalize();dd.y=.45;throwGrenade(1,V(b.x,b.y+1.6,b.z),dd,Math.min(16,6+dist*.62))}}
  else if(b.stun<=0){b.pt-=dt;if(!b.wp.length||b.pt<=0){const t=b.alert>0||Math.random()<.6?[Pl.x,Pl.z]:TR[Math.random()*TR.length|0];b.wp=path(b.x,b.z,t[0],t[1]);b.pt=2.5+Math.random()*2}
   const w0=b.wp[0];if(w0){if(Math.hypot(w0[0]-b.x,w0[1]-b.z)<.7)b.wp.shift();else{const ty=Math.atan2(w0[0]-b.x,w0[1]-b.z);let d=ty-b.yaw;d=Math.atan2(Math.sin(d),Math.cos(d));b.yaw+=d*Math.min(1,dt*7);moveE(b,Math.sin(b.yaw)*3.2*dt,Math.cos(b.yaw)*3.2*dt,.38);mvs=1}}}
  grav(b,dt);b.t+=dt*(mvs?8.5:1.6);const phase=b.t,sw=Math.sin(phase)*.82*mvs,bob=(.012+Math.abs(Math.cos(phase*2))*.025)*mvs+Math.sin(bt*1.7+b.t)*.008*(1-mvs);b.g.position.set(b.x,b.y,b.z);b.g.rotation.y=b.yaw;b.g.p.rl.rotation.x=sw;b.g.p.ll.rotation.x=-sw;b.g.p.body.position.y=12*PX+bob;b.g.p.body.rotation.x=mvs?.065:Math.sin(bt*1.5+b.t)*.012;b.g.p.head.rotation.x=-b.g.p.body.rotation.x*.35+Math.sin(phase)*.025*mvs;
  if(see||b.alert>0){b.g.p.ra.rotation.x=-1.45;b.g.p.la.rotation.x=-1.2;b.g.p.la.rotation.y=.4}else{b.g.p.ra.rotation.x=-sw;b.g.p.la.rotation.x=sw;b.g.p.la.rotation.y=0}}
 for(let i=bul.length-1;i>=0;i--)stepBullet(bul[i],dt,i);updGren(dt);
 for(const m of pool){if(!m.visible)continue;m.v.y-=m.gr*dt;m.position.addScaledVector(m.v,dt);const g=hgt(m.position.x,m.position.z);if(m.position.y<g+m.s/2){m.position.y=g+m.s/2;m.v.y*=-m.b;m.v.x*=.6;m.v.z*=.6}m.life-=dt;m.scale.setScalar(m.s*Math.min(1,m.life/.3));if(m.life<=0)m.visible=false}
 $('#hp').textContent='❤ '+Math.ceil(Pl.hp);$('#sc').textContent='ABATES '+Pl.k+'  •  MORTES '+Pl.d}
function loop(){requestAnimationFrame(loop);let dt=Math.min(clock.getDelta(),.05);if(previewActive&&previewScene){if(previewRig)previewRig.update(dt);if(previewWrap){previewT+=dt;previewWrap.rotation.set(previewPitch,previewYaw+(previewDrag?0:Math.sin(previewT*.7)*.22),.02)}ren.render(previewScene,previewCam);return}if(tsT>0){tsT-=dt;dt*=tscale}if(run&&G())update(dt);ren.render(scene,cam)}
/* ========== INPUT ========== */
const ui=$('#ui'),menu=$('#menu'),js=$('#js'),jk=$('#jk');let jt=null,lt2=null,jc,lp,sprintBtn=false;
const look=(dx,dy)=>{const w=G(),z=w&&aimT>.5?aimInfo(w).z:1,s=.005*cfg.sens/Math.sqrt(z);Pl.yaw-=dx*s;Pl.pitch-=dy*s;Pl.pitch=Math.max(-1.5,Math.min(1.5,Pl.pitch))};
ui.addEventListener('touchstart',e=>{e.preventDefault();for(const t of e.changedTouches){if(t.clientX<innerWidth*.4&&jt==null){jt=t.identifier;jc={x:t.clientX,y:t.clientY};js.hidden=false;js.style.left=t.clientX-50+'px';js.style.top=t.clientY-50+'px';jk.style.transform='none'}else if(lt2==null){lt2=t.identifier;lp={x:t.clientX,y:t.clientY}}}},{passive:false});
ui.addEventListener('touchmove',e=>{e.preventDefault();for(const t of e.changedTouches){if(t.identifier==jt){let dx=(t.clientX-jc.x)/50,dy=(t.clientY-jc.y)/50;const l=Math.hypot(dx,dy);if(l>1){dx/=l;dy/=l}mv.x=dx;mv.y=-dy;jk.style.transform=`translate(${dx*30}px,${dy*30}px)`}else if(t.identifier==lt2){look(t.clientX-lp.x,t.clientY-lp.y);lp={x:t.clientX,y:t.clientY}}}},{passive:false});
const tend=e=>{for(const t of e.changedTouches){if(t.identifier==jt){jt=null;mv.x=mv.y=0;js.hidden=true}if(t.identifier==lt2)lt2=null}};ui.addEventListener('touchend',tend);ui.addEventListener('touchcancel',tend);
function B(id,dn,up){const e=$('#'+id),d=ev=>{ev.preventDefault();ev.stopPropagation();e.classList.add('a');dn()},u=ev=>{ev.preventDefault();e.classList.remove('a');up&&up()};e.addEventListener('touchstart',d,{passive:false});e.addEventListener('touchend',u);e.addEventListener('touchcancel',u);e.addEventListener('mousedown',d);e.addEventListener('mouseup',u)}
B('bF',()=>{firing=true;fire()},()=>{firing=false;if(G()&&G().st.modes[G().mode%G().st.modes.length]!='burst')Pl.burst=0});B('bJ',()=>keys.sp=1,()=>keys.sp=0);B('bR',reload);B('bW',()=>setW(1-cur));B('bI',inspect);B('bS',()=>{aimOn=!aimOn});B('bG',grenade);B('bC',()=>crouch=!crouch);B('bX',()=>sprintBtn=true,()=>sprintBtn=false);B('bM',toggleMode);B('bZ',cycleZoom);
B('bP',()=>{run=false;Pl.act=null;if(grenadeView)grenadeView.root.visible=false;menu.hidden=false;ui.hidden=true;show('m1');syncScreenBtn();$('#bPlay').textContent='CONTINUAR';document.exitPointerLock&&document.exitPointerLock()});
const KM={KeyW:'w',KeyA:'a',KeyS:'s',KeyD:'d',Space:'sp',ShiftLeft:'sh'};
addEventListener('keydown',e=>{if(KM[e.code])keys[KM[e.code]]=1;if(e.code=='KeyR')reload();if(e.code=='KeyF')inspect();if(e.code=='Digit1')setW(0);if(e.code=='Digit2')setW(1);if(e.code=='KeyG')grenade();if(e.code=='KeyC')crouch=!crouch;if(e.code=='KeyB')toggleMode();if(e.code=='KeyV')cycleZoom();if(e.code=='KeyQ')setW(1-cur)});
addEventListener('keyup',e=>{if(KM[e.code])keys[KM[e.code]]=0});addEventListener('mousemove',e=>{if(document.pointerLockElement)look(e.movementX,e.movementY)});
addEventListener('mousedown',e=>{if(!run||e.target.closest('.b'))return;if(!document.pointerLockElement&&!('ontouchstart' in window)){ui.requestPointerLock();return}if(e.button==0){firing=true;fire()}if(e.button==2)aimOn=true});
addEventListener('mouseup',e=>{if(e.button==0){firing=false;Pl.burst=0}if(e.button==2)aimOn=false});addEventListener('contextmenu',e=>e.preventDefault());
addEventListener('wheel',e=>{if(run)setW(1-cur)});
/* ========== MENU / LOADOUT 3D ========== */
let previewActive=false,previewScene=null,previewCam=null,previewWrap=null,previewRig=null,previewReq=0,previewYaw=.55,previewPitch=-.12,previewZoom=1,previewBase=1,loadoutSlot='p',gunType='all',gunQuery='';
const show=id=>{if(id!=='m4')leavePreview();['m1','m2','m3','m4'].forEach(k=>$('#'+k).hidden=k!=id)};
document.querySelectorAll('[data-back]').forEach(b=>b.onclick=()=>show('m1'));
$('#bSkin').onclick=()=>{show('m2');grid()};$('#bCfg').onclick=()=>show('m3');
$('#bLoad').onclick=()=>{if(!inited)init();show('m4');enterPreview();renderLoadout()};
$('#sens').oninput=e=>cfg.sens=+e.target.value;$('#nb').oninput=e=>cfg.bots=+e.target.value;
const SLN={scope:'Mira',muzzle:'Cano / Boca',grip:'Empunhadura',laser:'Laser',stock:'Coronha',extended_mag:'Carregador / Munição'};
const cleanName=s=>String(s||'').replace(/§./g,'').replace(/_/g,' ').trim();
function setupPreview(){if(previewScene)return;previewScene=new T.Scene();previewScene.background=new T.Color(0x0f1511);previewCam=new T.PerspectiveCamera(30,1,.01,80);previewScene.add(new T.HemisphereLight(0xe2ecd6,0x28352b,1.15));const key=new T.DirectionalLight(0xfff0d4,1.6);key.position.set(3,5,4);previewScene.add(key);const fill=new T.DirectionalLight(0x9ebcdd,.6);fill.position.set(-4,2,-3);previewScene.add(fill);const rim=new T.DirectionalLight(0xffffff,.5);rim.position.set(0,3,-5);previewScene.add(rim);
 const ring=new T.Mesh(new T.RingGeometry(.5,.52,64),new T.MeshBasicMaterial({color:0x7da55a,transparent:true,opacity:.45,side:T.DoubleSide}));ring.rotation.x=-Math.PI/2;ring.position.y=-.3;previewScene.add(ring);previewRingMesh=ring;previewWrap=new T.Group();previewScene.add(previewWrap)}
function resizePreview(){if(!ren||!previewActive)return;const el=$('#weaponPreview'),w=Math.max(1,el.clientWidth),h=Math.max(1,el.clientHeight);ren.setSize(w,h,false);previewCam.aspect=w/h;previewCam.updateProjectionMatrix()}
function setPreviewDistance(){if(!previewCam)return;previewCam.position.set(previewBase*.18*previewZoom,previewBase*.28*previewZoom,previewBase*previewZoom);previewCam.lookAt(0,0,0)}
function disposePreviewRig(rig){if(!rig)return;rig.root.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material)(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>m.dispose())})}
function enterPreview(){setupPreview();previewActive=true;const el=$('#weaponPreview'),loading=el.querySelector('.preview-loading');if(loading)loading.hidden=true;el.appendChild(ren.domElement);ren.domElement.style.width='100%';ren.domElement.style.height='100%';ren.setPixelRatio(Math.min(devicePixelRatio||1,1.2));resizePreview()}
function leavePreview(){if(!previewActive)return;previewActive=false;previewReq++;disposePreviewRig(previewRig);previewRig=null;if(previewWrap)previewWrap.clear();if(ren){document.body.prepend(ren.domElement);ren.domElement.style.width='';ren.domElement.style.height='';ren.setPixelRatio(Math.min(devicePixelRatio||1,1.5));ren.setSize(innerWidth,innerHeight)}if(cam){cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix()}}
let previewRingMesh=null,previewFrame=null,previewT=0,openSlot=null;
function visBounds(root){const b=new T.Box3();root.updateMatrixWorld(true);root.traverse(o=>{if(!o.isMesh||!o.geometry)return;for(let p=o;p;p=p.parent)if(p.visible===false)return;if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();b.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld))});return b}
async function showPreview(id,att){const req=++previewReq;setupPreview();$('#previewName').textContent=cleanName(TZ.idx[id]?.name||id);const el=$('#weaponPreview'),loading=el.querySelector('.preview-loading');const first=!previewRig||!previewFrame||previewFrame.id!==id;if(loading&&first){loading.hidden=false;loading.textContent='CARREGANDO MODELO 3D...'}
 try{await TZ.load(id);if(req!==previewReq)return;const g=TZ.g[id],rig=new TZ.Rig(g.geo,g.tex,g.anim);TZ.mount(rig,id,att||{},null);rig.update(0);
  if(!previewFrame||previewFrame.id!==id){const bb=visBounds(rig.root),size=new T.Vector3(),center=new T.Vector3();bb.getSize(size);bb.getCenter(center);if(!Number.isFinite(size.x)||size.length()<.01){size.set(.4,.3,1);center.set(0,0,0)}previewFrame={id,center,base:Math.max(size.x,size.y,size.z,.35)};previewZoom=1}
  rig.root.position.copy(previewFrame.center).negate();disposePreviewRig(previewRig);previewWrap.clear();previewRig=rig;previewWrap.add(rig.root);previewBase=previewFrame.base*2.1;setPreviewDistance();if(previewRingMesh){previewRingMesh.scale.setScalar(previewFrame.base*1.5);previewRingMesh.position.y=-previewFrame.base*.32}previewWrap.rotation.set(previewPitch,previewYaw,.02);resizePreview();if(loading)loading.hidden=true}
 catch(e){console.error(e);if(req===previewReq&&loading){loading.hidden=false;loading.textContent='NÃO FOI POSSÍVEL CARREGAR ESTE MODELO'}}}
const previewEl=$('#weaponPreview');let previewDrag=null;
const ptrs=new Map();let pinch0=0;
previewEl.addEventListener('pointerdown',e=>{if(!previewActive)return;ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});previewDrag={x:e.clientX,y:e.clientY};if(ptrs.size===2){const [a,b]=[...ptrs.values()];pinch0=Math.hypot(a.x-b.x,a.y-b.y)}previewEl.setPointerCapture&&previewEl.setPointerCapture(e.pointerId)});
previewEl.addEventListener('pointermove',e=>{if(!ptrs.has(e.pointerId)||!previewWrap)return;ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(ptrs.size>=2){const [a,b]=[...ptrs.values()],d=Math.hypot(a.x-b.x,a.y-b.y);if(pinch0>0){previewZoom=Math.max(.5,Math.min(1.7,previewZoom*pinch0/d));setPreviewDistance()}pinch0=d;return}
 if(!previewDrag)return;const dx=e.clientX-previewDrag.x,dy=e.clientY-previewDrag.y;previewDrag={x:e.clientX,y:e.clientY};previewYaw+=dx*.009;previewPitch=Math.max(-.75,Math.min(.75,previewPitch+dy*.006));previewWrap.rotation.set(previewPitch,previewYaw,.02)});
const stopPreviewDrag=e=>{ptrs.delete(e.pointerId);pinch0=0;if(!ptrs.size)previewDrag=null;else{const q=[...ptrs.values()][0];previewDrag={x:q.x,y:q.y}}};previewEl.addEventListener('pointerup',stopPreviewDrag);previewEl.addEventListener('pointercancel',stopPreviewDrag);previewEl.addEventListener('wheel',e=>{if(!previewActive)return;e.preventDefault();previewZoom=Math.max(.62,Math.min(1.65,previewZoom*(e.deltaY>0?1.08:.92)));setPreviewDistance()},{passive:false});
function activeLoadout(){return cfg.ld[loadoutSlot]}
function chooseLoadoutSlot(k){loadoutSlot=k;openSlot=null;$('#ldPrimary').classList.toggle('on',k==='p');$('#ldSecondary').classList.toggle('on',k==='s');gunType='all';renderLoadout()}
$('#ldPrimary').onclick=()=>chooseLoadoutSlot('p');$('#ldSecondary').onclick=()=>chooseLoadoutSlot('s');
$('#gunSearch').oninput=e=>{gunQuery=e.target.value.toLowerCase();renderGunList()};
function renderGunTypes(){const el=$('#gunTypes');el.innerHTML='';const cats=[['all','TODAS'],...Object.entries(TN).map(([k,v])=>[k,v.toUpperCase()])];cats.forEach(([id,label])=>{const b=document.createElement('button');b.textContent=label;b.className=gunType===id?'on':'';b.onclick=()=>{gunType=id;renderGunTypes();renderGunList()};el.append(b)})}
function renderGunList(){const el=$('#gunList'),sec=loadoutSlot==='s';el.innerHTML='';const list=gunsOf(sec).filter(g=>(gunType==='all'||g.type===gunType)&&(!gunQuery||g.name.toLowerCase().includes(gunQuery)||g.id.toLowerCase().includes(gunQuery)));$('#gunCount').textContent=list.length+' ARMAS';list.forEach(g=>{const b=document.createElement('button');b.className='gun-option'+(activeLoadout().id===g.id?' on':'');const n=document.createElement('strong'),t=document.createElement('small');n.textContent=cleanName(g.name);t.textContent=(TN[g.type]||g.type).toUpperCase()+' · '+(g.st.rpm||'-')+' RPM';b.append(n,t);b.onclick=()=>{activeLoadout().id=g.id;activeLoadout().att={};openSlot=null;renderLoadout()};el.append(b)});const on=el.querySelector('.on');if(on)on.scrollIntoView({block:'nearest'})}
const SLI={scope:'◎',muzzle:'▰',grip:'☝',laser:'✦',stock:'▭',extended_mag:'▮'};
const slotsOf=id=>{const al=(TZ.idx[id]&&TZ.idx[id].al)||{};return Object.keys(al).filter(t=>(al[t]||[]).length)};
const attLabel=a=>{const at=TZ.att[a];return cleanName(at&&at.name||a)};
function attHint(id,t,a){const A=TZ.att[a]||{},m=TZ.idx[id];if(t==='scope'&&A.zoom&&A.zoom.length){const z=A.zoom.filter(n=>Number.isFinite(n)&&n>=1),f=n=>+n.toFixed(1);return z.length>1?z.map(n=>'x'+f(n)).join(' → '):'x'+f(z[0])}
 if(t==='extended_mag'){const x=(a.match(/(\d)$/)||[])[1],am=m.st.extended_mag_ammo_amount;return x&&am?am[+x-1]+' tiros':''}
 if(t==='muzzle'){const d=A.d||{};return d.silence?'SILENCIOSO':/bayonet/.test(a)?'BAIONETA':''}if(t==='laser')return'';return''}
function applyPart(t,a){const l=activeLoadout();if(a)l.att[t]=a;else delete l.att[t];renderAttachmentRack();renderWeaponStats();renderTabs();showPreview(l.id,l.att)}
function renderAttachmentRack(){const R=$('#attachmentRack'),l=activeLoadout(),slots=slotsOf(l.id),al=TZ.idx[l.id].al||{};R.innerHTML='';$('#slotCount').textContent=slots.length?slots.length+' SLOTS':'';
 if(!slots.length){R.innerHTML='<div class="slot-empty">Esta arma não aceita acessórios.<br>Só o modelo original.</div>';return}
 if(openSlot&&!slots.includes(openSlot))openSlot=null;
 if(openSlot){const t=openSlot,top=document.createElement('div');top.className='chooser-top';const back=document.createElement('button');back.textContent='‹ VOLTAR';back.onclick=()=>{openSlot=null;renderAttachmentRack()};const ti=document.createElement('strong');ti.textContent=(SLN[t]||t).toUpperCase();top.append(back,ti);R.append(top);
  const mk=(a,label,hint,cls)=>{const b=document.createElement('button');b.className='opt'+(cls||'')+((l.att[t]||'')===a?' on':'');const s=document.createElement('span');s.textContent=label;const sm=document.createElement('small');sm.textContent=hint||'';b.append(s,sm);b.onclick=()=>applyPart(t,a);R.append(b)};
  mk('','PADRÃO / SEM PEÇA','',' none');al[t].forEach(a=>mk(a,attLabel(a),attHint(l.id,t,a)));const on=R.querySelector('.opt.on');if(on)on.scrollIntoView({block:'center'});return}
 slots.forEach(t=>{const opts=['',...al[t]],cur=l.att[t]||'',card=document.createElement('div');card.className='slot-card';
  const ico=document.createElement('div');ico.className='slot-ico';ico.textContent=SLI[t]||'•';
  const main=document.createElement('button');main.className='slot-main';const sm=document.createElement('small'),st=document.createElement('strong');sm.textContent=(SLN[t]||t).toUpperCase();st.textContent=cur?attLabel(cur):'Padrão';if(cur)st.className='set';main.append(sm,st);main.onclick=()=>{openSlot=t;renderAttachmentRack()};
  const step=d=>{const i=opts.indexOf(cur);applyPart(t,opts[(i+d+opts.length)%opts.length])};
  const pv=document.createElement('button'),nx=document.createElement('button');pv.className=nx.className='arrow';pv.textContent='‹';nx.textContent='›';pv.onclick=()=>step(-1);nx.onclick=()=>step(1);
  card.append(ico,main,pv,nx);R.append(card)})}
function renderWeaponStats(){const l=activeLoadout(),st=TZ.stats(l.id,l.att),b0=TZ.stats(l.id,{}),el=$('#weaponStats');el.innerHTML='';
 const rec=s=>s.rpk*s.rp*(s.rpy>0?1:1),acc=s=>s.inac.aim;
 const M=[['DANO',st.dmg,b0.dmg,v=>Math.min(1,v/80),v=>+v.toFixed(1),1],['CADÊNCIA',st.rpm,b0.rpm,v=>Math.min(1,v/1000),v=>Math.round(v)+'',1],['CARREGADOR',st.mag,b0.mag,v=>Math.min(1,v/100),v=>v+'',1],
  ['PRECISÃO',acc(st),acc(b0),v=>1/(1+v*2),v=>Math.round(100/(1+v*2))+'%',-1],['ESTABILIDADE',rec(st),rec(b0),v=>1/(1+v/2),v=>Math.round(100/(1+v/2))+'%',-1],['PESO',st.w,b0.w,v=>Math.min(1,v/14),v=>v.toFixed(1)+' kg',-1]];
 M.forEach(([name,v,b,norm,fmt,dir])=>{const d=document.createElement('div');d.className='st';const diff=(v-b)*dir,e=Math.abs(v-b)>1e-6?(diff>0?'up':'dn'):'';
  d.innerHTML='<div class="st-top"><span>'+name+'</span><span><b>'+fmt(v)+'</b>'+(e?'<i class="'+e+'">'+(diff>0?'▲':'▼')+'</i>':'')+'</span></div><div class="bar"><u style="width:'+Math.round(norm(v)*100)+'%"></u></div>';el.append(d)})}
function renderTabs(){const a=cfg.ld.p,b=cfg.ld.s;$('#ldPName').textContent=cleanName(TZ.idx[a.id]&&TZ.idx[a.id].name)+(Object.keys(a.att).length?' +'+Object.keys(a.att).length:'');$('#ldSName').textContent=cleanName(TZ.idx[b.id]&&TZ.idx[b.id].name)+(Object.keys(b.att).length?' +'+Object.keys(b.att).length:'')}
function renderLoadout(){const l=activeLoadout();$('#gunSearch').value=gunQuery;$('#ldPrimary').classList.toggle('on',loadoutSlot==='p');$('#ldSecondary').classList.toggle('on',loadoutSlot==='s');renderTabs();renderGunTypes();renderGunList();renderAttachmentRack();renderWeaponStats();showPreview(l.id,l.att)}
$('#bLd').onclick=async()=>{const b=$('#bLd');b.textContent='APLICANDO...';b.disabled=true;try{Pl.act=null;if(inited&&run===false){await equipAll();WS.forEach(w=>w.skin=cfg.skin)}show('m1')}catch(e){b.textContent='ERRO AO APLICAR';console.error(e)}finally{b.disabled=false;if(!b.textContent.startsWith('ERRO'))b.textContent='APLICAR LOADOUT'}};
async function grid(){const Gd=$('#grid');Gd.innerHTML='';for(const s of SKINS_DB){const sk=await getSkin(s),d=document.createElement('div'),c=document.createElement('canvas');d.className='card'+(s.id==cfg.skin?' on':'');c.width=16;c.height=32;
 const g=c.getContext('2d'),k=sk.c.width/64,Dd=(a,b,w,h,x,y)=>g.drawImage(sk.c,a*k,b*k,w*k,h*k,x,y,w,h);Dd(8,8,8,8,4,0);Dd(40,8,8,8,4,0);Dd(20,20,8,12,4,8);Dd(44,20,4,12,0,8);Dd(36,52,4,12,12,8);Dd(4,20,4,12,4,20);Dd(20,52,4,12,8,20);
 d.append(c,s.name+(sk.c.width>64?' HD':''));d.onclick=()=>{cfg.skin=s.id;grid()};Gd.append(d)}}
$('#up').onchange=e=>{const f=e.target.files[0];if(!f)return;const r=new FileReader();r.onload=async()=>{const im=await imgLoad(r.result),s={id:'u'+Date.now(),name:f.name.replace(/\.png$/i,'').slice(0,12),src:r.result,slim:$('#slim').checked,hd:im.width>64};SKINS_DB.push(s);cfg.skin=s.id;grid()};r.readAsDataURL(f)};
// Tela cheia compartilhada: o botão MAXIMIZAR usa a mesma chamada acionada por JOGAR.
const screenBtn=$('#screenBtn');
function fullscreenActive(){return !!(document.fullscreenElement||document.webkitFullscreenElement)}
async function enterAppFullscreen(){
 const root=document.documentElement;
 // Manter exatamente a API usada pelo botão JOGAR, com fallback WebKit para navegadores móveis antigos.
 if(root.requestFullscreen)await root.requestFullscreen();
 else if(root.webkitRequestFullscreen)root.webkitRequestFullscreen();
 try{if(window.screen&&screen.orientation&&screen.orientation.lock)await screen.orientation.lock('landscape')}catch(e){}
}
async function leaveAppFullscreen(){
 if(document.exitFullscreen)await document.exitFullscreen();
 else if(document.webkitExitFullscreen)document.webkitExitFullscreen();
 try{if(window.screen&&screen.orientation&&screen.orientation.unlock)screen.orientation.unlock()}catch(e){}
}
function syncScreenBtn(){if(!screenBtn)return;const active=fullscreenActive();screenBtn.textContent=active?'▁ MINIMIZAR':'⛶ MAXIMIZAR';screenBtn.setAttribute('aria-label',active?'Minimizar/restaurar a tela':'Maximizar a tela');screenBtn.title=screenBtn.getAttribute('aria-label');screenBtn.dataset.fullscreen=active?'on':'off'}
async function toggleScreenSize(){try{if(fullscreenActive())await leaveAppFullscreen();else await enterAppFullscreen()}catch(e){console.warn('Tela cheia indisponível neste navegador:',e)}finally{syncScreenBtn()}}
if(screenBtn){screenBtn.addEventListener('click',toggleScreenSize);document.addEventListener('fullscreenchange',syncScreenBtn);document.addEventListener('webkitfullscreenchange',syncScreenBtn);syncScreenBtn()}
$('#bPlay').onclick=async()=>{const b=$('#bPlay'),t0=b.textContent;if(!window.__loaded)b.textContent='CARREGANDO ARMAS...';if(!inited)init();
 if(AC&&AC.state=='suspended')AC.resume();if(!AC){AC=new(window.AudioContext||window.webkitAudioContext)();NB=AC.createBuffer(1,AC.sampleRate,AC.sampleRate);const d=NB.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1}
 try{await enterAppFullscreen()}catch(e){console.warn('Não foi possível ativar tela cheia ao iniciar:',e)}
 try{if(!WS[0]||WS[0].id!=cfg.ld.p.id||WS[1].id!=cfg.ld.s.id||JSON.stringify(WS[0].sel)!=JSON.stringify(cfg.ld.p.att)||JSON.stringify(WS[1].sel)!=JSON.stringify(cfg.ld.s.att)||WS[0].skin!=cfg.skin){await equipAll();WS.forEach(w=>w.skin=cfg.skin)}}catch(e){b.textContent='ERRO: '+e.message;return}
 if(!bots.length||bots.length!=cfg.bots){await makeBots();const p=spawnPos(bots,0);Pl.x=p[0];Pl.z=p[1];Pl.y=0;Pl.hp=100;Pl.ar=50}
 b.textContent='CONTINUAR';menu.hidden=true;ui.hidden=false;syncScreenBtn();run=true;clock.getDelta()};
