const T=THREE,$=s=>document.querySelector(s),PX=0.0625,CS=1,MW=160,MH=108,D2R=Math.PI/180,CROSS_ROADS=[25,50,80,110,135];
/* ========== MUNDO VOXEL FIXO: 1 METRO = 1 BLOCO ========== */
const BASE_Y=-4,PLAYER_HEIGHT=2,CROUCH_HEIGHT=1.5,STEP_UP=1.001,AUTO_JUMP=true;
const WORLD_DATA=(()=>{
 const M=Array.from({length:MH},()=>Array(MW).fill('.'));
 const H=Array.from({length:MH},()=>Array(MW).fill(1));
 let seed=20261205;const rnd=()=>{seed=(seed*16807)%2147483647;return(seed-1)/2147483646};
 const center=i=>Math.round(MH*.5+Math.sin(i*.042)*6.8+Math.sin(i*.105)*2.4);
 // Colinas baixas em patamares de blocos inteiros.
 for(let j=1;j<MH-1;j++)for(let i=1;i<MW-1;i++){
  const n=1.75+.62*Math.sin(i*.063)+.48*Math.cos(j*.091)+.32*Math.sin((i+j)*.047)+.22*Math.cos((i-j)*.035);
  H[j][i]=Math.max(1,Math.min(3,Math.round(n)));
 }
 // Caminho principal de terra, com dois blocos de largura e bordas em degraus.
 for(let i=2;i<MW-2;i++){
  const z0=center(i);
  for(let j=Math.max(1,z0-3);j<=Math.min(MH-2,z0+3);j++){
   const d=Math.abs(j-z0);
   if(d<=1){M[j][i]='t';H[j][i]=1}
   else if(d===2){M[j][i]='d';H[j][i]=Math.min(H[j][i],2)}
  }
 }
 // Travessas de terra ligam as áreas abertas sem criar paredes altas.
 for(const x of CROSS_ROADS){
  const z0=center(x);
  for(let j=5;j<MH-5;j++){
   if(Math.abs(j-z0)<=1){M[j][x]='t';H[j][x]=1; if(x+1<MW-1){M[j][x+1]='t';H[j][x+1]=1}}
   else if(Math.abs(j-z0)===2){M[j][x]='d';H[j][x]=Math.min(H[j][x],2)}
  }
 }
 // Pequenos platôs de pedra como elementos ambientais, não como labirintos.
 for(const [cx,cz] of [[16,17],[38,84],[70,21],[120,82],[144,23],[92,54],[24,54],[136,55]]){
  for(let j=cz-2;j<=cz+2;j++)for(let i=cx-2;i<=cx+2;i++){
   if(i<2||j<2||i>=MW-2||j>=MH-2)continue;
   const d=Math.abs(i-cx)+Math.abs(j-cz);
   if(d<=2){M[j][i]='c';H[j][i]=Math.min(3,Math.max(H[j][i],2))}
  }
 }
 // Suaviza transições: toda diferença normal entre blocos vizinhos é no máximo um bloco.
 for(let pass=0;pass<8;pass++){
  let changed=false;
  for(let j=1;j<MH-1;j++)for(let i=1;i<MW-1;i++){
   for(const [di,dj] of [[1,0],[-1,0],[0,1],[0,-1]]){
    const ni=i+di,nj=j+dj;
    if(H[j][i]>H[nj][ni]+1){H[j][i]=H[nj][ni]+1;changed=true}
   }
  }
  if(!changed)break;
 }
 // Limites rochosos altos fecham o mundo de forma natural.
 for(let i=0;i<MW;i++){M[0][i]='#';M[MH-1][i]='#';H[0][i]=6;H[MH-1][i]=6}
 for(let j=0;j<MH;j++){M[j][0]='#';M[j][MW-1]='#';H[j][0]=6;H[j][MW-1]=6}
 return{map:M.map(r=>r.join('')),heights:H,center};
})();
const MAP=WORLD_DATA.map,HEIGHTS=WORLD_DATA.heights,roadCenter=WORLD_DATA.center;
const TR=[],staticProps=new Set(),SPAWN_POOLS={A:[],B:[]};
let VOXEL_MATS=null;
const key3=(i,j,k)=>i+','+j+','+k;
const inWorld=(i,j)=>i>=0&&j>=0&&i<MW&&j<MH;
function hgt(x,z){const i=Math.floor(x/CS),j=Math.floor(z/CS);return inWorld(i,j)?HEIGHTS[j][i]:6}
const cellC=(x,z)=>{const i=Math.floor(x/CS),j=Math.floor(z/CS);return inWorld(i,j)?MAP[j][i]:'#'};
function solidVoxel(i,j,k){if(!inWorld(i,j)||k<BASE_Y)return true;if(k<HEIGHTS[j][i])return true;return staticProps.has(key3(i,j,k))}
function actorHeight(e){return e===Pl&&e.eyeCrouch?CROUCH_HEIGHT:PLAYER_HEIGHT}
function actorRadius(e,r){return r ?? .30}
function groundForFootprint(x,z,r){let top=-Infinity;const pts=[[0,0],[-r,0],[r,0],[0,-r],[0,r],[-r*.7,-r*.7],[r*.7,-r*.7],[-r*.7,r*.7],[r*.7,r*.7]];for(const [dx,dz] of pts)top=Math.max(top,hgt(x+dx,z+dz));return top}
function bodyBlocked(x,z,r,feet,height){
 const pts=[[0,0],[-r,0],[r,0],[0,-r],[0,r],[-r*.7,-r*.7],[r*.7,-r*.7],[-r*.7,r*.7],[r*.7,r*.7]];
 const y0=Math.floor(feet+.001),y1=Math.ceil(feet+height-.001);
 for(const [dx,dz] of pts){const i=Math.floor((x+dx)/CS),j=Math.floor((z+dz)/CS);for(let k=y0;k<y1;k++)if(solidVoxel(i,j,k))return true}
 return false;
}
function moveE(e,dx,dz,r){
 r=actorRadius(e,r);const dist=Math.hypot(dx,dz),steps=Math.max(1,Math.ceil(dist/.22)),sx=dx/steps,sz=dz/steps,h=actorHeight(e);
 const axis=(nx,nz)=>{const ground=groundForFootprint(nx,nz,r),rise=ground-e.y;if(rise>STEP_UP)return false;
  // Auto-salto estilo Minecraft: sobe automaticamente um bloco, nunca dois.
  if(rise>.025&&e.y<ground-.025){if(AUTO_JUMP&&e.on&&e.vy<=.05&&rise<=STEP_UP){e.vy=6.5;e.on=false}return false}
  if(bodyBlocked(nx,nz,r,e.y,h))return false;e.x=nx;e.z=nz;return true};
 for(let n=0;n<steps;n++){if(Math.abs(sx)>.00001)axis(e.x+sx,e.z);if(Math.abs(sz)>.00001)axis(e.x,e.z+sz)}
}
function grav(e,dt){
 const r=actorRadius(e),height=actorHeight(e),ground=groundForFootprint(e.x,e.z,r);
 e.vy-=18*dt;let next=e.y+e.vy*dt;
 if(next>e.y&&bodyBlocked(e.x,e.z,r,next,height)){e.vy=0;next=e.y}
 if(e.vy<=0&&next<=ground){e.y=ground;e.vy=0;e.on=true}else{e.y=next;e.on=false}
}
const walk=(i,j)=>inWorld(i,j)&&i>0&&j>0&&i<MW-1&&j<MH-1&&hgt(i+.5,j+.5)<5&&!staticProps.has(key3(i,j,HEIGHTS[j][i]))&&!staticProps.has(key3(i,j,HEIGHTS[j][i]+1));
function path(sx,sz,tx,tz){
 const si=Math.floor(sx/CS),sj=Math.floor(sz/CS),ti=Math.floor(tx/CS),tj=Math.floor(tz/CS),k=(i,j)=>j*MW+i,pr=new Map([[k(si,sj),-1]]),q=[[si,sj]];
 for(let h=0;h<q.length;h++){const[i,j]=q[h];if(i===ti&&j===tj)break;for(const[di,dj]of[[1,0],[-1,0],[0,1],[0,-1]]){const ni=i+di,nj=j+dj;if(!walk(ni,nj)||pr.has(k(ni,nj))||Math.abs(hgt(ni+.5,nj+.5)-hgt(i+.5,j+.5))>STEP_UP)continue;pr.set(k(ni,nj),k(i,j));q.push([ni,nj])}}
 if(!pr.has(k(ti,tj)))return[];const out=[];for(let c=k(ti,tj);c!==-1&&c!==k(si,sj);c=pr.get(c))out.unshift([(c%MW+.5)*CS,((c/MW|0)+.5)*CS]);return out;
}
/* ========== ESTADO ========== */
const cfg={sens:1,bots:16,mode:'slaughter',skin:SKINS_DB[0].id,ld:{p:{id:'ak47',att:{}},s:{id:'glock_17',att:{}}}};
const MATCH={score:{A:0,B:0},caps:{A:0,B:0},time:300,ended:false,limit:50,capLimit:3};let matchEpoch=0;
const flags={A:null,B:null};
const otherTeam=t=>t==='A'?'B':'A';
const clampBots=n=>Math.max(2,Math.min(200,Math.round((Number(n)||16)/2)*2));
let ren,scene,cam,holder,run=false,inited=false,AC,NB,cur=0,aimOn=false,aimT=0,bobT=0,walkT=0,camBob=0,weatherLines=null,weatherOffsets=null,weatherY=null,mvAmt=0,firing=false,sprint=false,crouch=false,bloom=0,punch=0,sup=0,bt=0,artT=20,seq=0,silentNextStart=false;
const clock=new T.Clock(),keys={},bots=[],fx=[],pool=[],bul=[],gren=[],crates=[],WS=[null,null],SK={},Pl={x:0,y:0,z:0,vy:0,hp:100,ar:50,gr:2,st:100,dead:false,k:0,d:0,yaw:0,pitch:0,rec:0,on:true,rt:0,shake:0,eye:1.62,fcd:0,act:null,burst:0,team:'A',carriedFlag:null};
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
const BOT_GEOMETRIES=new Map();
function makeBotChar(sk){const g=new T.Group(),aw=sk.s.slim?3:4;g.p={};const add=(n,w,h,d,u,v,x,y,piv)=>{const k=[w,h,d,u,v].join(':');let geo=BOT_GEOMETRIES.get(k);if(!geo){geo=box(w,h,d,u,v);BOT_GEOMETRIES.set(k,geo)}const pv=new T.Group();pv.position.set(x*PX,y*PX,0);const m=new T.Mesh(geo,sk.m);m.position.y=(piv?-h/2:h/2)*PX;m.userData.part=n==='head'?'head':'body';pv.add(m);g.add(pv);g.p[n]=pv};
 add('head',8,8,8,0,0,0,24,0);add('body',8,12,4,16,16,0,12,0);add('ra',aw,12,4,40,16,-(4+aw/2),24,1);add('la',aw,12,4,32,48,4+aw/2,24,1);add('rl',4,12,4,0,16,-2,12,1);add('ll',4,12,4,16,48,2,12,1);return g}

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
 scene.background=new T.Color(0x9dc4df);scene.fog=new T.Fog(0xa8c2b0,105,190);
 scene.add(new T.HemisphereLight(0xd9efff,0x526044,1.18));
 const sun=new T.DirectionalLight(0xfff1d1,1.05);sun.position.set(38,72,24);scene.add(sun);
 const pxtex=(paint)=>{const c=document.createElement('canvas');c.width=c.height=16;const g=c.getContext('2d');g.imageSmoothingEnabled=false;paint(g);const t=new T.CanvasTexture(c);t.magFilter=T.NearestFilter;t.minFilter=T.NearestFilter;t.generateMipmaps=false;t.wrapS=t.wrapT=T.RepeatWrapping;t.encoding=T.sRGBEncoding;return t};
 const speckle=(g,colors,count)=>{for(let i=0;i<count;i++){g.fillStyle=colors[Math.floor(Math.random()*colors.length)];g.fillRect(Math.random()*16|0,Math.random()*16|0,1+(Math.random()*2|0),1+(Math.random()*2|0))}};
 const grassTop=pxtex(g=>{g.fillStyle='#72a946';g.fillRect(0,0,16,16);speckle(g,['#4f8432','#8cbd54','#6b9e3d','#5c9138'],72);g.fillStyle='#b0ca70';for(let i=0;i<9;i++)g.fillRect(Math.random()*16|0,Math.random()*16|0,1,1)});
 const grassSide=pxtex(g=>{g.fillStyle='#765238';g.fillRect(0,0,16,16);g.fillStyle='#72a946';g.fillRect(0,0,16,4);g.fillStyle='#4f8432';g.fillRect(0,4,16,1);speckle(g,['#563c29','#976d43','#68482e'],48)});
 const dirtTop=pxtex(g=>{g.fillStyle='#805b3b';g.fillRect(0,0,16,16);speckle(g,['#5a3d29','#a0784d','#704d32','#916743'],70)});
 const dirtSide=pxtex(g=>{g.fillStyle='#795538';g.fillRect(0,0,16,16);speckle(g,['#563b28','#9a7048','#68472e','#805b3b'],62)});
 const stoneTex=pxtex(g=>{g.fillStyle='#858d86';g.fillRect(0,0,16,16);speckle(g,['#626a64','#a6aaa1','#737c74','#555e57'],62);g.fillStyle='#515951';g.fillRect(0,7,16,1);g.fillRect(7,0,1,7);g.fillRect(11,8,1,8)});
 const woodSide=pxtex(g=>{g.fillStyle='#76512f';g.fillRect(0,0,16,16);g.fillStyle='#4d3825';for(let x=2;x<16;x+=5)g.fillRect(x,0,1,16);speckle(g,['#a07b4e','#67472c','#8a643d'],30)});
 const woodTop=pxtex(g=>{g.fillStyle='#a17b4b';g.fillRect(0,0,16,16);g.strokeStyle='#684b2d';g.lineWidth=1;g.strokeRect(2,2,12,12);g.strokeRect(5,5,6,6);g.fillStyle='#4b3522';g.fillRect(7,7,2,2)});
 const leafTex=pxtex(g=>{g.fillStyle='#4d8238';g.fillRect(0,0,16,16);speckle(g,['#315e2b','#74a347','#5d913c','#8db75a'],84)});
 // Os PNGs voxel incluídos são usados diretamente; a textura em canvas continua como fallback offline.
 const spriteTex=(texture,file)=>{if(typeof Image!=='function')return texture;const image=new Image();image.onload=()=>{texture.image=image;texture.needsUpdate=true};image.src='sprites/blocks/'+file+'.png';return texture};
 spriteTex(grassTop,'grass_top');spriteTex(grassSide,'grass_side');spriteTex(dirtTop,'dirt');spriteTex(dirtSide,'dirt');spriteTex(stoneTex,'stone');spriteTex(woodSide,'wood_side');spriteTex(woodTop,'wood_top');spriteTex(leafTex,'leaves');
 const grassBlock=[new T.MeshLambertMaterial({map:grassSide}),new T.MeshLambertMaterial({map:grassSide}),new T.MeshLambertMaterial({map:grassTop}),new T.MeshLambertMaterial({map:dirtTop}),new T.MeshLambertMaterial({map:grassSide}),new T.MeshLambertMaterial({map:grassSide})];
 const dirtBlock=[new T.MeshLambertMaterial({map:dirtSide}),new T.MeshLambertMaterial({map:dirtSide}),new T.MeshLambertMaterial({map:dirtTop}),new T.MeshLambertMaterial({map:dirtTop}),new T.MeshLambertMaterial({map:dirtSide}),new T.MeshLambertMaterial({map:dirtSide})];
 const stoneBlock=Array(6).fill(0).map(()=>new T.MeshLambertMaterial({map:stoneTex}));
 const woodBlock=[new T.MeshLambertMaterial({map:woodSide}),new T.MeshLambertMaterial({map:woodSide}),new T.MeshLambertMaterial({map:woodTop}),new T.MeshLambertMaterial({map:woodTop}),new T.MeshLambertMaterial({map:woodSide}),new T.MeshLambertMaterial({map:woodSide})];
 const leavesBlock=Array(6).fill(0).map(()=>new T.MeshLambertMaterial({map:leafTex}));
 VOXEL_MATS={grass:grassBlock,dirt:dirtBlock,stone:stoneBlock,wood:woodBlock,leaves:leavesBlock};
 const batches={grass:[],dirt:[],stone:[],wood:[],leaves:[]},queuedKeys=new Set();staticProps.clear();
 const queueBlock=(i,j,k,type,kind='terrain')=>{if(!inWorld(i,j))return;const key=key3(i,j,k);if(queuedKeys.has(key))return;queuedKeys.add(key);batches[type].push({i,j,k,kind})};
 // Cada célula é uma coluna real de cubos de 1 metro, com grama/terra/pedra por camada.
 for(let j=0;j<MH;j++)for(let i=0;i<MW;i++){
  const top=HEIGHTS[j][i],ch=MAP[j][i],surface=ch==='t'||ch==='d'?'dirt':ch==='c'||ch==='#'?'stone':'grass';
  // Só os cubos expostos entram na GPU; a coluna inteira continua sólida na colisão.
  queueBlock(i,j,top-1,surface,'terrain');
  for(const[di,dj]of[[1,0],[-1,0],[0,1],[0,-1]]){
   const ni=i+di,nj=j+dj,neighbor=inWorld(ni,nj)?HEIGHTS[nj][ni]:BASE_Y;
   for(let k=neighbor;k<top-1;k++)queueBlock(i,j,k,k>=top-3?'dirt':'stone','terrain-side');
  }
 }
 // Vegetação voxel em cubos inteiros; árvores não bloqueiam os caminhos principais.
 let seed=90512026;const rnd=()=>{seed=(seed*16807)%2147483647;return(seed-1)/2147483646};
 const treeSites=[];
 for(let tries=0;tries<2800&&treeSites.length<64;tries++){
  const i=5+(rnd()*(MW-10)|0),j=5+(rnd()*(MH-10)|0);
  if(MAP[j][i]!=='.')continue;
  if(Math.abs(j-roadCenter(i))<8||CROSS_ROADS.some(x=>Math.abs(i-x)<4))continue;
  if(treeSites.some(p=>Math.hypot(p[0]-i,p[1]-j)<5))continue;
  treeSites.push([i,j]);
 }
 for(let n=0;n<treeSites.length;n++){
  const [i,j]=treeSites[n],base=HEIGHTS[j][i],h=3+(n%3);
  for(let k=0;k<h;k++)queueBlock(i,j,base+k,'wood','prop');
  if(n%5!==0){
   const crown=base+h-1;
   for(let dy=0;dy<3;dy++)for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){
    if(Math.abs(dx)+Math.abs(dz)===2&&dy===0)continue;
    if(dx===0&&dz===0&&dy===0)continue;
    queueBlock(i+dx,j+dz,crown+dy,'leaves','prop');
   }
  }else{
   // Algumas árvores mortas preservam a ambientação anterior.
   queueBlock(i+1,j,base+h-1,'wood','prop');queueBlock(i-1,j,base+h,'wood','prop');
  }
 }
 // Pedras e pequenas ruínas feitas de blocos, afastadas do caminho central.
 for(let n=0;n<155;n++){
  const i=4+(rnd()*(MW-8)|0),j=4+(rnd()*(MH-8)|0);if(Math.abs(j-roadCenter(i))<6||CROSS_ROADS.some(x=>Math.abs(i-x)<3))continue;
  const base=HEIGHTS[j][i];queueBlock(i,j,base,'stone','prop');
  if(n%6===0)queueBlock(i+1,j,base,'stone','prop');
 }
 for(const [cx,cz] of [[13,13],[147,13],[16,94],[144,94],[68,10],[92,98],[42,54],[118,54]]){
  const base=HEIGHTS[cz][cx];
  for(let k=0;k<3;k++){queueBlock(cx-1,cz,base+k,'stone','prop');queueBlock(cx+1,cz,base+k,'stone','prop')}
  queueBlock(cx,cz,base+2,'stone','prop');
 }
 const cube=new T.BoxGeometry(1,1,1);
 for(const [type,list] of Object.entries(batches)){
  if(!list.length)continue;
  const im=new T.InstancedMesh(cube,VOXEL_MATS[type],list.length),mx=new T.Matrix4();
  list.forEach((b,n)=>{mx.makeTranslation(b.i+.5,b.k+.5,b.j+.5);im.setMatrixAt(n,mx);if(b.kind==='prop')staticProps.add(key3(b.i,b.j,b.k))});
  im.instanceMatrix.needsUpdate=true;scene.add(im);
 }
 // Plano inferior de segurança: a base das colunas continua sendo terra, nunca um vazio branco.
 const bedTex=pxtex(g=>{g.fillStyle='#58412d';g.fillRect(0,0,16,16);speckle(g,['#392c20','#76573a','#4a3524'],75)});
 const bed=new T.Mesh(new T.PlaneGeometry(MW,MH),new T.MeshLambertMaterial({map:bedTex}));bed.rotation.x=-Math.PI/2;bed.position.set(MW/2,BASE_Y-.025,MH/2);scene.add(bed);
 // Rotas válidas para os pontos de nascimento dos dois lados do mapa.
 TR.length=0;MAP.forEach((row,j)=>[...row].forEach((ch,i)=>{if(ch==='t')TR.push([(i+.5)*CS,(j+.5)*CS])}));
 // Seis zonas de surgimento independentes: três setores para cada equipe.
 for(const team of ['A','B']){const sideStart=team==='A'?0:MW/2,sideEnd=team==='A'?MW/2:MW;SPAWN_POOLS[team]=Array.from({length:3},(_,lane)=>{const lo=sideStart+(sideEnd-sideStart)*lane/3,hi=sideStart+(sideEnd-sideStart)*(lane+1)/3;return TR.filter(c=>c[0]>=lo&&c[0]<hi) }).filter(a=>a.length)}
 // Poças pequenas e planos de terra molhada, alinhados à altura real de cada bloco.
 const puddleTex=pxtex(g=>{g.fillStyle='rgba(43,77,82,.78)';g.fillRect(1,4,14,9);g.fillStyle='rgba(157,190,179,.7)';g.fillRect(3,5,7,1);g.fillRect(10,8,4,1)});let puddles=0;
 for(let tries=0;tries<720&&puddles<38;tries++){
  const i=3+(Math.random()*(MW-6)|0),j=3+(Math.random()*(MH-6)|0);if(MAP[j][i]!=='t'&&MAP[j][i]!=='d')continue;
  const m=new T.Mesh(new T.PlaneGeometry(.72,.38),new T.MeshBasicMaterial({map:puddleTex,transparent:true,opacity:.72,depthWrite:false,side:T.DoubleSide}));m.rotation.x=-Math.PI/2;m.rotation.z=Math.random()*Math.PI;m.position.set(i+.5,hgt(i+.5,j+.5)+.012,j+.5);scene.add(m);puddles++
 }
 // Chuva ambiente leve, limitada à região próxima ao jogador.
 const rc=110,ra=new Float32Array(rc*6);weatherOffsets=new Float32Array(rc*2);weatherY=new Float32Array(rc);
 for(let i=0;i<rc;i++){const x=(Math.random()-.5)*24,z=(Math.random()-.5)*24,y=2+Math.random()*12;weatherOffsets[i*2]=x;weatherOffsets[i*2+1]=z;weatherY[i]=y;const k=i*6;ra[k]=x;ra[k+1]=y;ra[k+2]=z;ra[k+3]=x+.025;ra[k+4]=y+.13;ra[k+5]=z+.025}
 const rg=new T.BufferGeometry();rg.setAttribute('position',new T.BufferAttribute(ra,3));weatherLines=new T.LineSegments(rg,new T.LineBasicMaterial({color:0xdde8df,transparent:true,opacity:.13,depthWrite:false}));scene.add(weatherLines);
 for(let i=0;i<160;i++){const m=new T.Mesh(new T.BoxGeometry(.08,.08,.08),new T.MeshBasicMaterial());m.visible=false;scene.add(m);pool.push(m)}
 [[22,8],[52,8],[108,8],[138,8],[22,MH-9],[52,MH-9],[108,MH-9],[138,MH-9]].forEach(([i,j])=>{const m=new T.Mesh(new T.BoxGeometry(.7,.45,.5),new T.MeshLambertMaterial({map:woodSide})),c=new T.Mesh(new T.BoxGeometry(.5,.1,.1),new T.MeshBasicMaterial({color:0xddaa55}));c.position.set(0,.26,0);m.add(c);const p=TR.reduce((a,b)=>Math.hypot(b[0]-(i+.5)*CS,b[1]-(j+.5)*CS)<Math.hypot(a[0]-(i+.5)*CS,a[1]-(j+.5)*CS)?b:a);m.position.set(p[0],hgt(p[0],p[1])+.25,p[1]);m.userData={t:0};scene.add(m);crates.push(m)});
 window.fl=new T.Mesh(new T.PlaneGeometry(.35,.35),new T.MeshBasicMaterial({color:0xffcc44,transparent:true,blending:T.AdditiveBlending,side:T.DoubleSide,depthWrite:false}));fl.visible=false;scene.add(fl);
 window.fl2=new T.PointLight(0xffaa44,2,9);scene.add(fl2);fl2.visible=false;window.lt=new T.PointLight(0xffffff,0,60);scene.add(lt);
}
function init(){ren=new T.WebGLRenderer({antialias:false});ren.setPixelRatio(Math.min(devicePixelRatio,1.5));document.body.prepend(ren.domElement);scene=new T.Scene();cam=new T.PerspectiveCamera(75,1,.03,220);cam.rotation.order='YXZ';scene.add(cam);
 holder=new T.Group();cam.add(holder);buildWorld();createFlags();onresize();addEventListener('resize',onresize);loop();inited=true}
function onresize(){if(previewActive){resizePreview();return}ren.setSize(innerWidth,innerHeight);cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix()}
function spawnPos(avoid,sideB){const team=sideB?'B':'A',sectors=SPAWN_POOLS[team].filter(a=>a.length),fallback=TR.filter(c=>sideB?c[0]>MW*.5:c[0]<=MW*.5),pool=sectors.length?sectors[Math.random()*sectors.length|0]:(fallback.length?fallback:TR);let best=null,bd=-1;for(let i=0;i<Math.min(32,pool.length*2);i++){const c=pool[Math.random()*pool.length|0],d=Math.min(150,...avoid.map(a=>Math.hypot(a.x-c[0],a.z-c[1])));if(d>bd){bd=d;best=c}}return best||[(sideB?MW*.75:MW*.25),roadCenter(sideB?MW*.75:MW*.25)]}
/* ========== LOADOUT / ARMAS TaCZ ========== */
const gunsOf=t=>Object.values(TZ.idx).filter(g=>t?g.type=='pistol':g.type!='pistol').sort((a,b)=>a.type.localeCompare(b.type)||a.name.localeCompare(b.name));
const TN={rifle:'Fuzil',smg:'SMG',sniper:'Sniper',dmr:'DMR',mg:'Metralhadora',shotgun:'Escopeta',pistol:'Pistola',rpg:'Lançador'};
async function equip(i){const l=cfg.ld[i?'s':'p'];await TZ.load(l.id);if(AC)await TZ.snd(l.id,AC);const g=TZ.g[l.id],sk=await getSkin(SKINS_DB.find(s=>s.id==cfg.skin)||SKINS_DB[0]);
 if(WS[i])holder.remove(WS[i].rig.root);const rig=new TZ.Rig(g.geo,g.tex,g.anim);TZ.mount(rig,l.id,l.att,side=>TZ.makeArm(sk,side));
 rig.onSnd=n=>TZ.play(AC,n,.9);const st=TZ.stats(l.id,l.att);rig.root.visible=false;holder.add(rig.root);WS[i]={id:l.id,st,rig,sel:l.att,a:st.mag,r:st.mag*4,mode:0,zi:0,aimK:0};
}
async function equipAll(silent=false){await Promise.all([equip(0),equip(1)]);const gs=await getSkin(SKINS_DB.find(s=>s.id==cfg.skin)||SKINS_DB[0]);makeGrenadeView(gs);cur=0;resetWeaponPose();setW(0,1,silent)}
function syncWeaponRoots(){WS.forEach((w,i)=>{if(w&&w.rig&&w.rig.root)w.rig.root.visible=!Pl.dead&&i===cur&&!(Pl.act&&Pl.act.n==='grenade')})}
function resetWeaponPose(){WS.forEach(w=>{if(w&&w.rig){w.rig.cur=null;w.rig.update(0)}});if(grenadeView)grenadeView.root.visible=false;if(holder)holder.visible=true;aimT=0;aimOn=false;syncWeaponRoots()}
function setW(i,f,instant=false){if(!WS[i])return;if(!f&&(i===cur||Pl.dead))return;if(Pl.act&&Pl.act.n==='grenade')return;aimOn=false;Pl.act=null;WS.forEach(w=>{if(w&&w.rig)w.rig.root.visible=false});cur=i;const w=G();w.rig.root.visible=true;Pl.burst=0;
 if(instant){w.rig.cur=null;w.rig.update(0);if(holder){holder.position.set(0,0,0);holder.rotation.set(0,0,0);holder.visible=true}aimT=0;syncWeaponRoots();$('#bS').hidden=false;$('#dot').hidden=true;return}
 const l=w.rig.play('draw');Pl.act={n:'draw',w,t:0,d:Math.max(.22,w.st.draw+.12)};if(l===0)Pl.act.fb=1;TZ.play(AC,w.st&&TZ.idx[w.id].snd.draw);$('#bS').hidden=false;$('#dot').hidden=true}
function endAct(){const a=Pl.act;Pl.act=null;if(a&&a.n=='bolt'){}}
function reload(){const w=G();if(!w||Pl.act||Pl.dead||w.a>=w.st.mag||w.r<=0)return;aimOn=false;firing=false;Pl.burst=0;const s=w.st,an=w.rig.an||{},hasShellSequence=!!(an.reload_intro&&an.reload_loop&&an.reload_end);
 if(s.rl.type==='manual'||hasShellSequence){startManual(w);return}const emp=w.a<=0,n=emp?'reload_empty':'reload_tactical',L=w.rig.play(n),fd=(s.rl.feed||{})[emp?'empty':'tactical']||1.5,cd=(s.rl.cooldown||{})[emp?'empty':'tactical']||2;
 Pl.act={n:'rl',w,t:0,d:Math.max(L,cd,fd+.12),feed:fd,emp,fb:!L}}
function startManual(w){const an=w.rig.an||{},empty=w.a<=0&&!!an.reload_intro_empty,n=empty?'reload_intro_empty':'reload_intro',L=w.rig.play(n);Pl.act={n:'rm',w,t:0,d:L||.65,ph:'i',fb:!L}}
function actUpdate(dt){const a=Pl.act;if(!a)return;a.t+=dt;const w=a.w;
 if(a.n=='rl'){if(!a.fed&&a.t>=a.feed){a.fed=1;const k=Math.min(w.st.mag+(a.emp?0:1)-w.a,w.r);w.a+=k;w.r-=k}if(a.t>=a.d){endAct()}}
 else if(a.n=='rm'){if(a.t>=a.d){if(a.ph==='e'){endAct();return}if(a.ph==='l'&&w.r>0&&w.a<w.st.mag){w.a++;w.r--}
   if(w.a<w.st.mag&&w.r>0&&!a.stop){a.ph='l';const L=w.rig.play('reload_loop');a.d=L||.62;a.t=0}else{a.ph='e';const L=w.rig.play('reload_end');a.d=L||.8;a.t=0}}}
 else if(a.n=='grenade'){const p=Math.min(1,a.t/a.d),up=Math.min(1,p/.28),open=Math.max(0,Math.min(1,(p-.28)/.25)),throwT=Math.max(0,Math.min(1,(p-.58)/.25)),ease=x=>x*x*(3-2*x);
  if(grenadeView){const q=ease(up),o=ease(open),th=ease(throwT);grenadeView.root.visible=true;grenadeView.root.position.set(.02+th*.34,-.08-q*.12+th*.2,-.05-th*.18);grenadeView.root.rotation.set(-.08+th*.45,.08+th*.38,-.16-th*.65);grenadeView.model.position.set(.22+o*.06,-.2+o*.08-th*.16,-.62+th*.2);grenadeView.model.rotation.set(.28-o*.3+th*.4,.15+o*.25,-.3+o*.25-th*.65);grenadeView.right.rotation.set(.12-th*.55,0,-.32-th*.55);grenadeView.left.visible=p>.2&&p<.68;grenadeView.left.rotation.set(.08+o*.5,0,.42-o*.9);const lever=grenadeView.model.userData.lever,pin=grenadeView.model.userData.pin;if(lever)lever.rotation.z=-o*.9;if(pin){pin.position.set(-o*.08,o*.18,o*.03);pin.rotation.z=o*1.5}}
  if(!a.thrown&&p>=.68){a.thrown=true;Pl.gr=Math.max(0,Pl.gr-1);const d=V(0,.18,-1).applyQuaternion(cam.quaternion).normalize();throwGrenade(Pl.team,cam.position.clone().addScaledVector(d,.62),d,13);if(grenadeView&&grenadeView.model.userData.pin)grenadeView.model.userData.pin.visible=false;tone(180,.09,.16,'square');feed('Granada lançada · '+Pl.gr+' restante(s)')}
  if(a.t>=a.d){if(grenadeView)grenadeView.root.visible=false;endAct();syncWeaponRoots();if(G()){const ww=G(),L=ww.rig.play('draw');Pl.act={n:'draw',w:ww,t:0,d:Math.max(.22,L||0),fb:!L}}}}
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
function newBullet(p,d,s,own,w,mulD=1,spd,team){const m=new T.Mesh(new T.BoxGeometry(.012,.012,.7),new T.MeshBasicMaterial({color:own?0xff9a60:(parseInt((TZ.idx[w.id].tr||'#ffd080').slice(1),16)),transparent:true,opacity:.9}));m.position.copy(p);scene.add(m);
 const sp=spd||s.speed;bul.push({p:p.clone(),v:d.clone().multiplyScalar(sp),s,own,m,pierce:s.pierce,tr:0,o0:p.clone(),dm:1,w,team:team||(own?null:Pl.team),mulD})}
function stepBullet(b,dt,i){const L=b.v.length()*dt,steps=Math.max(1,Math.ceil(L/1.5)),sd=dt/steps;
 for(let k=0;k<steps;k++){b.v.y-=b.s.grav*20*sd;const sl=b.v.length()*sd,d=b.v.clone().normalize(),o=b.p.clone();
  const r=rayWorld(o,d,sl),hit=hitEnemyActor(o,d,Math.min(r,sl),b.team);if(hit){b.p.addScaledVector(d,hit.dist);const dist=b.tr+hit.dist;if(hit.player){hurt(b.s.dmgAt(dist)*b.mulD*b.dm*DK*.6,b.o0,hit.head,b.team);return die(b,i)}botHit(hit.bot,b,dist,hit.part==='head',b.p);if(--b.pierce<=0)return die(b,i);b.dm*=.6;b.p.addScaledVector(d,.5);continue}
  if(r<sl){b.p.addScaledVector(d,r);if(wallHit(b,d))b.p.addScaledVector(d,.35),b.dm*=.55;else return die(b,i);continue}
  if(b.team!==Pl.team){const dd=o.distanceTo(V(Pl.x,Pl.y+1,Pl.z));if(dd<2.2&&!b.wz){b.wz=1;sup=Math.min(1,sup+.35);snd(.1,.25,4000)}}
  b.p.addScaledVector(d,sl);b.tr+=sl;if(b.tr>b.s.life*b.s.speed*1.5||b.p.y<-.5)return die(b,i)}
 b.m.position.copy(b.p);b.m.lookAt(b.p.clone().add(b.v));return false}
function die(b,i){scene.remove(b.m);b.m.geometry.dispose();bul.splice(bul.indexOf(b),1);return true}
function rayWorld(o,d,range){for(let t=0;t<range;t+=.2){const x=o.x+d.x*t,y=o.y+d.y*t,z=o.z+d.z*t;if(y<0||hgt(x,z)>y)return t}return range}
const rc=new T.Raycaster();
function hitBots(o,d,range,team){const targets=[],limit=range+1.25,limit2=limit*limit;for(const b of bots){if(b.dead||b.team===team)continue;const dx=b.x-o.x,dz=b.z-o.z;if(dx*dx+dz*dz<=limit2)targets.push(b.g)}if(!targets.length)return null;rc.set(o,d);rc.near=0;rc.far=range;const h=rc.intersectObjects(targets,true)[0];if(!h)return null;let g=h.object;while(g.parent&&!g.p)g=g.parent;return{dist:h.distance,bot:bots.find(b=>b.g===g),part:h.object.userData.part}}
function rayPlayerHit(o,d,range,team){if(Pl.dead||Pl.team===team)return null;const center=V(Pl.x,Pl.y+1,Pl.z),t=center.clone().sub(o).dot(d);if(t<0||t>range)return null;const p=o.clone().addScaledVector(d,t),r=Math.hypot(p.x-Pl.x,p.z-Pl.z),h=Pl.eyeCrouch?CROUCH_HEIGHT:PLAYER_HEIGHT;if(r>.43||p.y<Pl.y+.08||p.y>Pl.y+h)return null;return{dist:t,player:true,head:p.y>Pl.y+h-.32}}
function hitEnemyActor(o,d,range,team){let best=hitBots(o,d,range,team);const ph=rayPlayerHit(o,d,range,team);if(ph&&(!best||ph.dist<best.dist))best=ph;return best}
function wallHit(b,d,en){const p=b.p,c=cellC(p.x,p.z),pen=!en&&(c=='s'||c=='w'||c=='x'||c=='p')&&(b.s.pierce>1||b.s.dmg>=14||b.s.pellets==1&&b.s.dmg>=9&&c!='s');
 const col=c=='s'?0x8a7a55:c=='B'||c=='#'||c=='h'?0x999999:0x6e5b3d;burst(p,col,6,3.2,.05);decal(p,d);smoke(p,1,.4,0x888888);if(b.s.expl)explode(p,b.s.expl.radius||4,(b.s.expl.damage||10)*DK,b.team);else if(!pen)snd(.05,.2,2500);return pen}
function botHit(bt,b,dist,head,p){const d=b.s.dmgAt(dist)*b.dm*DK*(head?b.s.hs:1);if(b.s.expl){explode(p,b.s.expl.radius||4,(b.s.expl.damage||10)*DK,b.team);return}damageBot(bt,d,head,p,b.v,b.team,b.own===0)}
function damageBot(bt,d,head,p,vel,sourceTeam=null,playerSource=false){if(!bt||bt.dead||(sourceTeam&&sourceTeam===bt.team))return;bt.hp-=d;bt.alert=5;bt.stun=.18;burst(p,0xaa0000,head?16:9,4);if(vel){bt.kx=vel.x*.003;bt.kz=vel.z*.003}tone(head?1400:900,.06,.12,'triangle');if(playerSource)hit(head?2:1);
 if(bt.hp<=0&&!bt.dead){bt.dead=true;bt.rt=4.5;bt.g.rotation.x=-1.5;if(bt.carriedFlag)dropFlag(bt);if(sourceTeam)MATCH.score[sourceTeam]++;if(playerSource)Pl.k++;tone(500,.2,.14,'sine');feed((head?'☠ HEADSHOT — ':'')+'Soldado do lado '+bt.team+' eliminado');/* Eliminações não alteram o delta global: a partida segue em velocidade normal. */if(Math.random()<.12)setTimeout(()=>feed(MEME[Math.random()*MEME.length|0]),1500);checkMatchEnd()}}
const MEME=['"É SÓ UM ARRANHÃO" — Soldado Pablo','Sargento: "ÀS ARMAS, SEUS SOLDADOS DE LATA"','Mensagem do QG: "avancem" (de novo)','"Natal vai acabar antes da guerra"','Chuva de lama detectada','Alguém esqueceu de fechar o portão da trincheira'];
function hurt(d,from,head,sourceTeam=null){if(Pl.dead)return;const ab=Math.min(Pl.ar,d*.6);Pl.ar-=ab;Pl.hp-=d-ab;Pl.shake=.07;punch=1;const e=$('#dmg');e.style.opacity=1;setTimeout(()=>e.style.opacity=0,250);snd(.1,.5,700);if(from){const a=Math.atan2(from.x-Pl.x,from.z-Pl.z);Pl.yaw+=Math.sin(a-Pl.yaw)*.02}
 if(Pl.hp<=0){Pl.hp=0;Pl.dead=true;Pl.d++;Pl.rt=3;if(sourceTeam&&sourceTeam!==Pl.team)MATCH.score[sourceTeam]++;dropFlag(Pl);resetHeldInputs();Pl.act=null;aimOn=false;resetWeaponPose();$('#deathScreen').hidden=false;$('#deathActions').hidden=true;document.exitPointerLock&&document.exitPointerLock();tone(620,.42,.025,'sine');checkMatchEnd()}}
function explode(p,r,dmg,sourceTeam=null){burst(p,0xff9a30,24,9,.1);smoke(p,16,3,0x555555);for(let i=0;i<10;i++)spawn(p,rv(8).add(V(0,5,0)),0x5b4a33,1.2,.12);lt.position.copy(p);lt.color.set(0xffaa55);lt.intensity=4;lt.userData.t=.15;snd(.7,1,500);snd(1.2,.7,200);
 const dp=Math.hypot(p.x-Pl.x,p.y-Pl.y,p.z-Pl.z);if(sourceTeam&&sourceTeam!==Pl.team)Pl.shake=Math.max(Pl.shake,Math.min(.25,1.4/(dp+1)));if(dp<r&&!Pl.dead&&(!sourceTeam||sourceTeam!==Pl.team))hurt(dmg*(1-dp/r),p,false,sourceTeam);
 bots.forEach(b=>{if(b.dead||sourceTeam&&sourceTeam===b.team)return;const d=Math.hypot(b.x-p.x,b.y+1-p.y,b.z-p.z);if(d<r)damageBot(b,dmg*(1-d/r),false,V(b.x,b.y+1,b.z),V(b.x-p.x,0,b.z-p.z).multiplyScalar(30),sourceTeam,false)})}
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
function throwGrenade(team,from,dir,spd){const m=makeGrenadeModel(.82);if(m.userData.pin)m.userData.pin.visible=false;if(m.userData.lever)m.userData.lever.rotation.z=-.9;scene.add(m);gren.push({m,p:from.clone(),v:dir.clone().multiplyScalar(spd),t:2.4,team});m.position.copy(from)}
function grenade(){if(Pl.gr<=0||Pl.dead||!run||Pl.act||!grenadeView)return;aimOn=false;firing=false;Pl.burst=0;const pin=grenadeView.model.userData.pin,lever=grenadeView.model.userData.lever;if(pin){pin.visible=true;pin.position.set(0,0,0);pin.rotation.set(0,0,0)}if(lever)lever.rotation.set(0,0,0);grenadeView.left.visible=true;Pl.act={n:'grenade',w:G(),t:0,d:1.22,thrown:false};tone(260,.07,.11,'triangle')}
function updGren(dt){for(let i=gren.length-1;i>=0;i--){const g=gren[i];g.t-=dt;g.v.y-=14*dt;const n=g.p.clone().addScaledVector(g.v,dt);
 if(hgt(n.x,n.z)>n.y-.05){if(hgt(n.x,g.p.z)>n.y-.05)g.v.x*=-.45;if(hgt(g.p.x,n.z)>n.y-.05)g.v.z*=-.45;if(hgt(g.p.x,g.p.z)<=g.p.y-.05&&n.y<=hgt(n.x,n.z)){n.y=hgt(n.x,n.z)+.05;g.v.y*=-.35;g.v.x*=.7;g.v.z*=.7}else n.copy(g.p)}
 g.p.copy(n);g.m.position.copy(g.p);g.m.rotation.x+=dt*8;g.m.rotation.z+=dt*4;if(g.t<=0){scene.remove(g.m);gren.splice(i,1);explode(g.p,7,150,g.team)}}}
/* ========== EQUIPES, BANDEIRAS E IA ========== */
const BG=()=>{const L=Object.values(TZ.idx).filter(g=>!['rpg','mg'].includes(g.type));return L[Math.random()*L.length|0]};
function basePoint(team){const x=team==='A'?8:MW-8,targetZ=roadCenter(x);return TR.reduce((a,p)=>Math.abs(p[0]-x)+Math.abs(p[1]-targetZ)<Math.abs(a[0]-x)+Math.abs(a[1]-targetZ)?p:a,TR[0]||[x,targetZ])}
function makeFlag(team){const p=basePoint(team),root=new T.Group(),pole=new T.Mesh(new T.CylinderGeometry(.055,.075,2.8,6),new T.MeshLambertMaterial({color:0xaaa99b})),cloth=new T.Mesh(new T.BoxGeometry(.82,.48,.055),new T.MeshLambertMaterial({color:team==='A'?0x378ee8:0xd94b4b,emissive:team==='A'?0x071a32:0x300707})),base=new T.Mesh(new T.CylinderGeometry(.34,.42,.16,8),new T.MeshLambertMaterial({color:0x4d514b}));pole.position.y=1.4;cloth.position.set(.42,2.35,0);base.position.y=.08;root.add(pole,cloth,base);root.position.set(p[0],hgt(p[0],p[1]),p[1]);scene.add(root);return{team,root,homeX:p[0],homeZ:p[1],x:p[0],z:p[1],carrier:null,atBase:true}}
function createFlags(){if(!flags.A)flags.A=makeFlag('A');if(!flags.B)flags.B=makeFlag('B');resetFlags()}
function resetFlags(){for(const f of Object.values(flags)){if(!f)continue;if(f.carrier)f.carrier.carriedFlag=null;f.carrier=null;f.atBase=true;f.x=f.homeX;f.z=f.homeZ;syncFlagVisual(f)}}
function syncFlagVisual(f){if(!f||!f.root)return;const carrier=f.carrier;if(carrier){f.x=carrier.x;f.z=carrier.z;f.root.position.set(carrier.x,carrier.y+2.05,carrier.z);f.root.rotation.y=carrier.yaw||0}else{f.root.position.set(f.x,hgt(f.x,f.z)+(f.atBase?0:.2),f.z);f.root.rotation.y=0}f.root.visible=true}
function dropFlag(actor){const f=actor&&actor.carriedFlag;if(!f)return;f.carrier=null;f.atBase=false;f.x=actor.x;f.z=actor.z;actor.carriedFlag=null;syncFlagVisual(f);if(actor===Pl)feed('Bandeira inimiga derrubada!')}
function returnFlag(f){if(!f)return;f.carrier=null;f.atBase=true;f.x=f.homeX;f.z=f.homeZ;syncFlagVisual(f)}
function tryFlagInteract(actor){if(!actor||actor.dead||cfg.mode!=='ctf'||!flags.A||!flags.B)return;const own=flags[actor.team],enemy=flags[otherTeam(actor.team)];if(actor.carriedFlag){if(own.atBase&&Math.hypot(actor.x-own.homeX,actor.z-own.homeZ)<1.9){const f=actor.carriedFlag;actor.carriedFlag=null;returnFlag(f);MATCH.caps[actor.team]++;MATCH.score[actor.team]+=5;if(actor===Pl)feed('BANDEIRA CAPTURADA! +1');else feed('Lado '+actor.team+' capturou a bandeira');tone(880,.22,.18,'triangle');checkMatchEnd()}return}
 if(!own.atBase&&!own.carrier&&Math.hypot(actor.x-own.x,actor.z-own.z)<1.35){returnFlag(own);if(actor===Pl)feed('Sua bandeira voltou à base');tone(720,.12,.12,'sine');return}
 if(!enemy.carrier&&Math.hypot(actor.x-enemy.x,actor.z-enemy.z)<1.4){enemy.carrier=actor;enemy.atBase=false;actor.carriedFlag=enemy;syncFlagVisual(enemy);if(actor===Pl)feed('Você pegou a bandeira inimiga! Volte à base');else if(enemy.team===actor.team){}tone(540,.15,.14,'triangle')}}
function updateFlags(){if(cfg.mode!=='ctf'){Object.values(flags).forEach(f=>{if(f&&f.root)f.root.visible=false});return}Object.values(flags).forEach(syncFlagVisual)}
function checkMatchEnd(){if(MATCH.ended)return;let winner=null;if(cfg.mode==='ctf'){if(MATCH.caps.A>=MATCH.capLimit)winner='A';else if(MATCH.caps.B>=MATCH.capLimit)winner='B'}else{if(MATCH.score.A>=MATCH.limit)winner='A';else if(MATCH.score.B>=MATCH.limit)winner='B'}if(MATCH.time<=0){let a=cfg.mode==='ctf'?MATCH.caps.A:MATCH.score.A,b=cfg.mode==='ctf'?MATCH.caps.B:MATCH.score.B;if(cfg.mode==='ctf'&&a===b){a=MATCH.score.A;b=MATCH.score.B}winner=a===b?'EMPATE':a>b?'A':'B'}if(winner!==null)finishMatch(winner)}
function finishMatch(winner){if(MATCH.ended)return;MATCH.ended=true;run=false;resetHeldInputs();$('#deathScreen').hidden=true;$('#deathActions').hidden=true;const title=winner==='EMPATE'?'EMPATE!':'LADO '+winner+' VENCEU!';$('#roundTitle').textContent=title;$('#roundStats').textContent=cfg.mode==='ctf'?`Capturas ${MATCH.caps.A} × ${MATCH.caps.B} · Abates ${MATCH.score.A} × ${MATCH.score.B}`:`Abates ${MATCH.score.A} × ${MATCH.score.B}`;$('#roundEnd').hidden=false;document.exitPointerLock&&document.exitPointerLock()}
function formatTime(t){t=Math.max(0,Math.ceil(t));return String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0')}
function closestEnemy(b,maxRange=52){const max2=maxRange*maxRange,near=[];for(const e of bots){if(e.dead||e.team===b.team)continue;const dx=e.x-b.x,dz=e.z-b.z,d2=dx*dx+dz*dz;if(d2>=max2)continue;let at=near.length;while(at>0&&near[at-1].d2>d2)at--;if(at<10){near.splice(at,0,{actor:e,d2});if(near.length>10)near.pop()}}if(!Pl.dead&&Pl.team!==b.team){const dx=Pl.x-b.x,dz=Pl.z-b.z,d2=dx*dx+dz*dz;if(d2<max2){let at=near.length;while(at>0&&near[at-1].d2>d2)at--;if(at<10){near.splice(at,0,{actor:Pl,d2});if(near.length>10)near.pop()}}}for(const c of near)if(los(b,c.actor))return{actor:c.actor,dist:Math.sqrt(c.d2)};return null}
function objectiveForBot(b){if(cfg.mode!=='ctf')return null;const own=flags[b.team],enemy=flags[otherTeam(b.team)];if(b.carriedFlag||(enemy.carrier&&enemy.carrier.team===b.team))return{x:own.homeX,z:own.homeZ,kind:'escort'};if(own.carrier&&own.carrier.team!==b.team)return{x:own.carrier.x,z:own.carrier.z,kind:'defend'};if(!own.atBase&&!own.carrier)return{x:own.x,z:own.z,kind:'return'};return{x:enemy.x,z:enemy.z,kind:'flag'}}
async function makeBots(){bots.forEach(b=>{if(b.carriedFlag)dropFlag(b);scene.remove(b.g)});bots.length=0;const total=clampBots(cfg.bots);cfg.bots=total;for(let i=0;i<total;i++){const team=i%2===0?'A':'B',s=SKINS_DB[Math.random()*SKINS_DB.length|0],sk=await getSkin(s),g=total>40?makeBotChar(sk):makeChar(sk),gm=BG(),st=TZ.stats(gm.id,{});const gun=new T.Mesh(new T.BoxGeometry(.06,.08,.55),new T.MeshLambertMaterial({color:0x222222}));gun.position.set(-.05,-.5,.25);g.p.ra.add(gun);const marker=new T.Mesh(new T.BoxGeometry(.22,.12,.22),new T.MeshBasicMaterial({color:team==='A'?0x399cff:0xff5555}));marker.position.set(0,2.14,0);g.add(marker);scene.add(g);const b={g,gm,st,team,marker,x:0,y:0,z:0,vy:0,hp:100,dead:false,rt:0,yaw:0,t:Math.random()*9,sd:Math.random()<.5?1:-1,alert:0,on:true,pt:0,wp:[],stun:0,kx:0,kz:0,sk:Math.random()*.72+.62,thinkT:Math.random()*.4,fireT:Math.random()*.8,grenadeT:25+Math.random()*18,grenades:1,target:null,lastX:0,lastZ:0,carriedFlag:null,role:Math.random()<.24?'support':Math.random()<.5?'flanker':'assault'};respawnBot(b);bots.push(b)}}
function respawnBot(b){if(b.carriedFlag)dropFlag(b);const p=spawnPos([Pl,...bots.filter(x=>x!==b&&!x.dead)],b.team==='B');b.x=p[0];b.z=p[1];b.y=hgt(b.x,b.z);b.vy=0;b.hp=100;b.dead=false;b.g.rotation.x=0;b.g.visible=true;b.wp=[];b.pathGoalX=NaN;b.pathGoalZ=NaN;b.pathT=0;b.pt=0;b.alert=0;b.target=null;b.thinkT=.15+Math.random()*.35;b.fireT=.3+Math.random()*.8;b.grenades=1;b.grenadeT=28+Math.random()*18;b.stun=0;b.kx=b.kz=0;b.carriedFlag=null}
const los=(a,b)=>{const ea=a.y+1.62,eb=b.y+(b.eyeCrouch?1.27:1.55),n=Math.hypot(b.x-a.x,b.z-a.z)/.5;for(let i=1;i<n;i++){const u=i/n;if(hgt(a.x+(b.x-a.x)*u,a.z+(b.z-a.z)*u)>ea+(eb-ea)*u)return false}return true};
function botShoot(b,target,dist){const e=V(b.x,b.y+1.55,b.z).add(V(Math.sin(b.yaw),0,Math.cos(b.yaw)).multiplyScalar(.6)),t=V(target.x,target.y+(target===Pl?(target.eyeCrouch?1.27:1.62):1.25),target.z),d=t.sub(e).normalize(),er=(.032+dist*.00125)/b.sk;d.x+=(Math.random()-.5)*er;d.y+=(Math.random()-.5)*er;d.z+=(Math.random()-.5)*er;d.normalize();newBullet(e,d,b.st,1,{id:b.gm.id},.78,Math.min(b.st.speed,165),b.team);snd(.12,Math.max(.035,.42-dist*.014),1200)}
function botMoveToward(b,x,z,dt,speed=3.15){const dx=x-b.x,dz=z-b.z;if(Math.hypot(dx,dz)<.55)return 0;const ty=Math.atan2(dx,dz);let d=ty-b.yaw;d=Math.atan2(Math.sin(d),Math.cos(d));b.yaw+=d*Math.min(1,dt*6.5);moveE(b,Math.sin(b.yaw)*speed*dt,Math.cos(b.yaw)*speed*dt,.30);return 1}
function updateBot(b,dt){if(b.dead){b.rt-=dt;b.g.position.set(b.x,b.y+.3,b.z);if(b.rt<=0)respawnBot(b);return}b.stun-=dt;b.fireT-=dt;b.grenadeT-=dt;b.thinkT-=dt;let mvs=0;const near=b.thinkT<=0;if(near){b.thinkT=.30+Math.min(.72,bots.length*.0035)+Math.random()*.18;const found=closestEnemy(b);if(found){b.target=found.actor;b.lastX=found.actor.x;b.lastZ=found.actor.z;b.alert=4.2}else if(b.alert>0){b.alert-=.3}else b.target=null}
 if(b.kx||b.kz){moveE(b,b.kx,b.kz,.30);b.kx*=.75;b.kz*=.75}
 const target=b.target&&!b.target.dead&&b.target.team!==b.team?b.target:null,dist=target?Math.hypot(target.x-b.x,target.z-b.z):Infinity,visible=!!(target&&dist<54&&los(b,target));
 if(visible&&b.stun<=0){b.alert=4.2;b.lastX=target.x;b.lastZ=target.z;const ty=Math.atan2(target.x-b.x,target.z-b.z);let d=ty-b.yaw;d=Math.atan2(Math.sin(d),Math.cos(d));b.yaw+=d*Math.min(1,dt*(4.6+b.sk*2.5));const flank=b.role==='flanker'?Math.sin(b.t*1.2+b.sd)*.42+b.sd*.72:b.role==='support'?Math.sin(b.t*.8+b.sd)*.18+b.sd*.18:Math.sin(b.t*1.2+b.sd)*.28+b.sd*.4,fw=b.hp<30?-.85:b.role==='support'?(dist>17?.65:dist<9?-.5:.02):(dist>15?1:dist<6?-.38:.05);const pace=(b.hp<30?2.6:b.role==='flanker'?3.35:3.05)*dt;moveE(b,(Math.sin(b.yaw)*fw+Math.cos(b.yaw)*flank)*pace,(Math.cos(b.yaw)*fw-Math.sin(b.yaw)*flank)*pace,.30);mvs=1;
  const aimErr=Math.abs(d);if(aimErr<.23&&dist<48&&b.fireT<=0){botShoot(b,target,dist);const cadence=60/Math.max(120,b.st.rpm||450);b.fireT=Math.max(.16,cadence*(b.st.type==='shotgun'?2.6:1.55)+(1-b.sk)*.16)}
  // Granadas muito raras: só uma por vida, quando há vantagem e distância segura.
  if(b.grenades>0&&b.grenadeT<=0&&dist>9&&dist<19&&Math.random()<dt*.075){const nearby=bots.filter(x=>!x.dead&&x.team!==b.team&&Math.hypot(x.x-target.x,x.z-target.z)<4).length;if(nearby>=1){const allies=bots.some(x=>!x.dead&&x.team===b.team&&x!==b&&Math.hypot(x.x-target.x,x.z-target.z)<5);if(!allies){b.grenades--;b.grenadeT=999;const dd=V(target.x-b.x,0,target.z-b.z).normalize();dd.y=.42;throwGrenade(b.team,V(b.x,b.y+1.6,b.z),dd,Math.min(15,7+dist*.38))}}}
 }else if(b.stun<=0){const objective=objectiveForBot(b);let tx,tz;
  if(b.alert>0&&Number.isFinite(b.lastX)&&Number.isFinite(b.lastZ)){tx=b.lastX;tz=b.lastZ;b.alert=Math.max(0,b.alert-dt*.8)}
  else if(objective){tx=objective.x;tz=objective.z}
  else{b.pt-=dt;const atPatrolGoal=Number.isFinite(b.pathGoalX)&&Math.hypot(b.x-b.pathGoalX,b.z-b.pathGoalZ)<1.1;if(!Number.isFinite(b.pathGoalX)||b.pt<=0||atPatrolGoal){const p=TR[Math.random()*TR.length|0];b.pathGoalX=p[0];b.pathGoalZ=p[1];b.wp=path(b.x,b.z,p[0],p[1]);b.pt=3.2+Math.random()*2.4;b.pathT=.7}tx=b.pathGoalX;tz=b.pathGoalZ}
  if(Number.isFinite(tx)&&Number.isFinite(tz)){b.pathT=(b.pathT||0)-dt;const changed=!Number.isFinite(b.pathGoalX)||Math.hypot(b.pathGoalX-tx,b.pathGoalZ-tz)>2.4,farWithoutPath=!b.wp.length&&Math.hypot(b.x-tx,b.z-tz)>1.2;if(changed||(farWithoutPath&&b.pathT<=0)){b.wp=path(b.x,b.z,tx,tz);b.pathGoalX=tx;b.pathGoalZ=tz;b.pathT=.7}const wp=b.wp[0]||[tx,tz];if(Math.hypot(wp[0]-b.x,wp[1]-b.z)<.75)b.wp.shift();else mvs=botMoveToward(b,wp[0],wp[1],dt,b.hp<30?2.7:3.2)}}
 grav(b,dt);tryFlagInteract(b);b.t+=dt*(mvs?8.5:1.6);const phase=b.t,sw=Math.sin(phase)*.82*mvs,bob=(.012+Math.abs(Math.cos(phase*2))*.025)*mvs+Math.sin(bt*1.7+b.t)*.008*(1-mvs);b.g.position.set(b.x,b.y,b.z);b.g.rotation.y=b.yaw;b.g.p.rl.rotation.x=sw;b.g.p.ll.rotation.x=-sw;b.g.p.body.position.y=12*PX+bob;b.g.p.body.rotation.x=mvs?.065:Math.sin(bt*1.5+b.t)*.012;b.g.p.head.rotation.x=-b.g.p.body.rotation.x*.35+Math.sin(phase)*.025*mvs;if(visible||b.alert>0){b.g.p.ra.rotation.x=-1.45;b.g.p.la.rotation.x=-1.2;b.g.p.la.rotation.y=.4}else{b.g.p.ra.rotation.x=-sw;b.g.p.la.rotation.x=sw;b.g.p.la.rotation.y=0}}
/* ========== LOOP ========== */
function resetHeldInputs(){if(typeof controlReleases!=='undefined')for(const release of controlReleases.values())release(null);firing=false;Pl.burst=0;sprintBtn=false;sprint=false;crouch=false;aimOn=false;Pl.leanSel=0;for(const k of Object.keys(keys))keys[k]=0;mv.x=mv.y=0;}
function clearRoundEffects(){for(const b of bul){scene.remove(b.m);b.m.geometry.dispose();b.m.material.dispose()}bul.length=0;for(const g of gren)scene.remove(g.m);gren.length=0;for(const m of pool)m.visible=false;for(const d of decals)scene.remove(d);decals.length=0;flashT=0;fl.visible=fl2.visible=false;lt.intensity=0;}
function respawnPlayer(){if(!Pl.dead||MATCH.ended)return;resetHeldInputs();menu.hidden=true;ui.hidden=false;run=true;const p=spawnPos(bots.filter(b=>!b.dead),false);Object.assign(Pl,{x:p[0],z:p[1],y:hgt(p[0],p[1]),vy:0,hp:100,ar:50,gr:2,st:100,dead:false,rt:0,on:true,carriedFlag:null,yaw:0,pitch:0,rec:0,shake:0,eye:1.62,eyeCrouch:false,leanV:0,leanSh:0,act:null,fcd:0,dryT:0,burst:0});
 WS.forEach(w=>{if(w){w.a=w.st.mag;w.r=w.st.mag*4;w.mode=0;w.zi=0;w.sp=0}});resetWeaponPose();setW(0,1,true);if(cam){cam.position.set(Pl.x,Pl.y+Pl.eye,Pl.z);cam.rotation.set(0,0,0);cam.fov=75;cam.updateProjectionMatrix()}camBob=0;punch=bloom=sup=0;$('#deathScreen').hidden=true;$('#deathActions').hidden=true;feed('Você voltou ao combate · Lado A');}
function resetMatch(silentWeapons=false){matchEpoch++;MATCH.score.A=MATCH.score.B=0;MATCH.caps.A=MATCH.caps.B=0;MATCH.time=300;MATCH.ended=false;Pl.team='A';Pl.k=Pl.d=0;Pl.hp=100;Pl.ar=50;Pl.gr=2;Pl.st=100;Pl.dead=false;Pl.rt=0;Pl.vy=0;Pl.on=true;Pl.carriedFlag=null;Pl.yaw=0;Pl.pitch=0;Pl.rec=0;Pl.shake=0;Pl.eye=1.62;Pl.eyeCrouch=false;Pl.leanV=Pl.leanSh=0;Pl.act=null;Pl.fcd=0;Pl.dryT=0;resetHeldInputs();clearRoundEffects();punch=bloom=sup=camBob=0;const p=spawnPos(bots,false);Pl.x=p[0];Pl.z=p[1];Pl.y=hgt(Pl.x,Pl.z);WS.forEach(w=>{if(w){w.a=w.st.mag;w.r=w.st.mag*4;w.mode=0;w.zi=0}});bots.forEach(respawnBot);resetFlags();resetWeaponPose();setW(0,1,silentWeapons);if(cam){cam.fov=75;cam.updateProjectionMatrix()}artT=20;$('#deathScreen').hidden=true;$('#deathActions').hidden=true;$('#roundEnd').hidden=true;feed(cfg.mode==='ctf'?'Lado A (azul): pegue a bandeira vermelha e volte para a sua base.':'Você está no Lado A (azul). Elimine os soldados do Lado B (vermelho).')}
async function beginMatch(){cfg.bots=clampBots(cfg.bots);if(bots.length!==cfg.bots)await makeBots();const silentWeapons=silentNextStart;silentNextStart=false;resetMatch(silentWeapons);menu.hidden=true;ui.hidden=false;placeScreenToggle('game');syncScreenBtn();run=true;clock.getDelta();}
function updateWeather(dt){if(!weatherLines||!weatherOffsets||!weatherY)return;const a=weatherLines.geometry.attributes.position.array;for(let i=0;i<weatherY.length;i++){weatherY[i]-=dt*8.5;if(weatherY[i]<.8)weatherY[i]=9+Math.random()*7;const k=i*6,x=Pl.x+weatherOffsets[i*2],z=Pl.z+weatherOffsets[i*2+1],y=Pl.y+weatherY[i];a[k]=x;a[k+1]=y;a[k+2]=z;a[k+3]=x+.035;a[k+4]=y+.16;a[k+5]=z+.035}weatherLines.geometry.attributes.position.needsUpdate=true}
function update(dt){Pl.fcd-=dt;Pl.dryT=(Pl.dryT||0)-dt;bt+=dt;const w=G();if(firing&&w&&w.st.modes[w.mode%w.st.modes.length]==='auto')fire();if(firing&&w&&w.st.modes[w.mode%w.st.modes.length]==='burst'&&Pl.burst>0)fire();if(Pl.act&&Pl.act.n==='rm'&&firing)Pl.act.stop=1;
 Pl.eyeCrouch=crouch&&!sprint;const te=Pl.eyeCrouch?1.27:1.62;Pl.eye+=(te-Pl.eye)*Math.min(1,dt*10);
 if(Pl.dead){Pl.rt=Math.max(0,Pl.rt-dt);camBob+=(0-camBob)*Math.min(1,dt*8);cam.position.y=Math.max(Pl.y+.3,cam.position.y-dt*2);if(Pl.rt<=0&&!MATCH.ended)$('#deathActions').hidden=false}
 else{let mx=mv.x+(keys.d?1:0)-(keys.a?1:0),my=mv.y+(keys.w?1:0)-(keys.s?1:0);const l=Math.hypot(mx,my);if(l>1){mx/=l;my/=l}mvAmt=Math.min(1,l);const want=(keys.sh||sprintBtn)&&my>.3&&Pl.st>5&&!aimOn&&!Pl.eyeCrouch&&!(Pl.act&&Pl.act.n==='rl');if(sprintBtn&&(sprint&&!want||aimOn||crouch||Pl.st<=5||(Pl.act&&Pl.act.n==='rl')))sprintBtn=false;sprint=!!want;$('#bX').classList.toggle('on',sprintBtn);Pl.st=Math.max(0,Math.min(100,Pl.st+(sprint?-22:14)*dt));
  const ws=w?w.st:{w:3,mv:{}},mvm=1+(ws.mv.base||0)+(aimOn?ws.mv.aim||-.2:0)+(Pl.act&&Pl.act.n==='rl'?ws.mv.reload||-.15:0)-Math.min(.4,ws.w*.015),spd=(sprint?7.4:Pl.eyeCrouch?2.6:aimOn?2.8:5)*mvm*(1-sup*.2)*(Pl.dryS||1)*dt,sy=Math.sin(Pl.yaw),cy=Math.cos(Pl.yaw);moveE(Pl,(-sy*my+cy*mx)*spd,(-cy*my-sy*mx)*spd,.30);if(keys.sp&&Pl.on)Pl.vy=6.5;grav(Pl,dt);tryFlagInteract(Pl);
  walkT+=dt*(sprint?12:8)*mvAmt;const bobTarget=mvAmt*(sprint?.058:.026);camBob+=(bobTarget-camBob)*Math.min(1,dt*8);const r=Math.min(Pl.rec,dt*3);Pl.pitch-=r;Pl.rec-=r;Pl.pitch=Math.max(-1.5,Math.min(1.5,Pl.pitch));Pl.shake=Math.max(0,Pl.shake-dt*.25);const sh=Pl.shake*(Math.random()-.5);if(sprint)Pl.leanSel=0;const ln=sprint?0:Math.max(-1,Math.min(1,(keys.le?1:0)-(keys.lq?1:0)+(Pl.leanSel||0)));$('#bQ').classList.toggle('on',Pl.leanSel==-1);$('#bE').classList.toggle('on',Pl.leanSel==1);Pl.leanV=(Pl.leanV||0)+(ln-(Pl.leanV||0))*Math.min(1,dt*9);const rx_=Math.cos(Pl.yaw),rz_=-Math.sin(Pl.yaw),ey=Pl.y+Pl.eye,sg=Math.sign(Pl.leanV);let lo=Math.abs(Pl.leanV)*.42;if(sg){while(lo>0&&(solidVoxel(Math.floor(Pl.x+rx_*sg*(lo+.18)),Math.floor(Pl.z+rz_*sg*(lo+.18)),Math.floor(ey))||solidVoxel(Math.floor(Pl.x+rx_*sg*(lo+.18)),Math.floor(Pl.z+rz_*sg*(lo+.18)),Math.floor(ey-.8))))lo-=.04;lo=Math.max(0,lo)}const lf=Math.abs(Pl.leanV)>.001?lo/(Math.abs(Pl.leanV)*.42):0;Pl.leanSh=lo*sg;cam.position.set(Pl.x+rx_*Pl.leanSh,ey+Math.sin(walkT*2)*camBob*(sprint?1:.58)-Math.abs(Pl.leanSh)*.08,Pl.z+rz_*Pl.leanSh);cam.rotation.set(Pl.pitch+sh,Pl.yaw+sh*.7,sh*2+Math.sin(walkT)*camBob*.11-Pl.leanV*lf*.2)}
 updateWeather(dt);sup=Math.max(0,sup-dt*.4);bloom=Math.max(0,bloom-dt*.05);punch=Math.max(0,punch-dt*7);crates.forEach(c=>{c.rotation.y+=dt;if(c.userData.t>0){c.userData.t-=dt;c.visible=c.userData.t<=0}else if(!Pl.dead&&Math.hypot(c.position.x-Pl.x,c.position.z-Pl.z)<1.3){Pl.hp=Math.min(100,Pl.hp+35);Pl.ar=100;Pl.gr=Math.min(4,Pl.gr+2);WS.forEach(q=>q&&(q.r=q.st.mag*5));c.userData.t=25;c.visible=false;feed('Suprimentos coletados: vida, colete, munição e granadas');tone(660,.12,.12,'sine')}});if(lt.intensity>0){lt.userData.t-=dt;lt.intensity=Math.max(0,lt.userData.t*20)}
 artT-=dt;if(artT<=0&&run&&!Pl.dead){artT=32+Math.random()*28;feed('⚠ ARTILHARIA!');tone(1400,1.1,.06,'sine');const tgt=V(Pl.x+(Math.random()-.5)*34,0,Pl.z+(Math.random()-.5)*34);tgt.x=Math.max(3,Math.min(MW*CS-3,tgt.x));tgt.z=Math.max(3,Math.min(MH*CS-3,tgt.z));tgt.y=hgt(tgt.x,tgt.z);const epoch=matchEpoch;for(let i=0;i<3;i++)setTimeout(()=>{if(run&&epoch===matchEpoch){const q=tgt.clone().add(V((Math.random()-.5)*7,0,(Math.random()-.5)*7));q.y=hgt(q.x,q.z)+.1;explode(q,6,90,null)}},1300+i*550)}
 if(w){const r=w.rig,a=Pl.act,s=w.st;aimT+=((aimOn&&!sprint&&!(a&&a.n!=='bolt'&&a.n!=='draw'))?1:-1)*dt/Math.max(.1,s.aim);aimT=Math.max(0,Math.min(1,aimT));const ai=aimInfo(w),z=1+(ai.z-1)*aimT,fov=2*Math.atan(Math.tan(37.5*D2R)/z)/D2R+punch*1.5;cam.fov+=(fov-cam.fov)*Math.min(1,dt*14);cam.updateProjectionMatrix();const grenadeAct=!!(a&&a.n==='grenade'),full=ai.full&&aimT>.92&&!grenadeAct,scopeEl=$('#scope');scopeEl.hidden=!full;scopeEl.dataset.sight=full?(w.sel.scope||'default'):'default';scopeEl.classList.remove('model-reticle');holder.visible=!full;$('#dot').hidden=!(aimT>.8&&ai.dot&&!full);$('#cross').style.opacity=aimT>.3?0:1;r.root.visible=!Pl.dead&&!grenadeAct;if(grenadeView)grenadeView.root.visible=grenadeAct;const off=r.idle.clone().multiplyScalar(-1).lerp(r.iron.clone().multiplyScalar(-1),aimT);r.root.position.copy(off);bobT+=dt*(sprint?10:7)*mvAmt;let px=Math.sin(bobT)*.006*mvAmt*(1-aimT*.8),py=Math.abs(Math.cos(bobT))*.008*mvAmt*(1-aimT*.8),pz=0,rx=0,ry=0,rz=0;const spT=sprint?1:0;w.sp=(w.sp||0)+(spT-(w.sp||0))*Math.min(1,dt*9);rx-=w.sp*.6;ry+=w.sp*.2;py-=w.sp*.55;px+=w.sp*.05;if(a){const p=a.d?Math.min(a.t/a.d,1):1;if(a.fb){const sn=Math.sin(Math.PI*p);if(a.n==='draw'){py-=.45*(1-p);rx-=1*(1-p)}else if(a.n==='rl'){rx+=.5*sn;rz+=.4*sn;py-=.12*sn}else if(a.n==='insp'){ry+=sn*1.3;rz+=Math.sin(6.28*p)*.4}}}r.update(dt);holder.position.set(px,py,pz+punch*.012);holder.rotation.set(rx+punch*.012,ry,rz);actUpdate(dt);flashT-=dt;const fo=flashT>0&&holder.visible&&!full&&!s.silenced;fl.visible=fl2.visible=fo;if(fo&&r.flash){const m=r.root.localToWorld(r.flash.clone());fl.position.copy(m);fl.quaternion.copy(cam.quaternion);fl.rotateZ(Math.random()*6);fl2.position.copy(m);if(Math.random()<.6)smoke(m,1,.8,0x999999)}const ls=r.atts&&r.atts.laser;if(ls){if(!w.lz){w.lz=new T.Mesh(new T.SphereGeometry(.04,6,6),new T.MeshBasicMaterial({color:0xff2222,depthTest:false}));scene.add(w.lz)}const d=V(0,0,-1).applyQuaternion(cam.quaternion),o=cam.position;w.lz.position.copy(o).addScaledVector(d,rayWorld(o,d,60)-.05);w.lz.visible=holder.visible&&!full&&cur===WS.indexOf(w)}else if(w.lz)w.lz.visible=false;$('#am').innerHTML=s.name+' ['+s.modes[w.mode%s.modes.length].toUpperCase()+']<br>'+w.a+' / '+w.r+'<br><span style="font-size:13px">🛡'+Math.ceil(Pl.ar)+' 💣'+Pl.gr+(ai.z>1.3?' 🔍'+ai.z.toFixed(1)+'x':'')+'</span>'}
 for(const b of bots)updateBot(b,dt);updateFlags();for(let i=bul.length-1;i>=0;i--)stepBullet(bul[i],dt,i);updGren(dt);for(const m of pool){if(!m.visible)continue;m.v.y-=m.gr*dt;m.position.addScaledVector(m.v,dt);const g=hgt(m.position.x,m.position.z);if(m.position.y<g+m.s/2){m.position.y=g+m.s/2;m.v.y*=-m.b;m.v.x*=.6;m.v.z*=.6}m.life-=dt;m.scale.setScalar(m.s*Math.min(1,m.life/.3));if(m.life<=0)m.visible=false}
 MATCH.time=Math.max(0,MATCH.time-dt);checkMatchEnd();const mode=cfg.mode==='ctf'?'BANDEIRA':'MATANÇA',score=cfg.mode==='ctf'?`${MATCH.caps.A} × ${MATCH.caps.B} CAP`:`${MATCH.score.A} × ${MATCH.score.B}`;$('#hp').textContent='❤ '+Math.ceil(Pl.hp);$('#sc').textContent=`A ${score} B · ${formatTime(MATCH.time)} · ${mode}`;}
function loop(){requestAnimationFrame(loop);let dt=Math.min(clock.getDelta(),.05);if(previewActive&&previewScene){if(previewRig)previewRig.update(dt);if(previewWrap){previewT+=dt;previewWrap.rotation.set(previewPitch,previewYaw+(previewDrag?0:Math.sin(previewT*.7)*.22),.02)}ren.render(previewScene,previewCam);return}if(run&&G())update(dt);ren.render(scene,cam)}
/* ========== INPUT ========== */
const ui=$('#ui'),menu=$('#menu'),js=$('#js'),jk=$('#jk');let jt=null,lt2=null,jc,lp,sprintBtn=false;
const look=(dx,dy)=>{const w=G(),z=w&&aimT>.5?aimInfo(w).z:1,s=.005*cfg.sens/Math.sqrt(z);Pl.yaw-=dx*s;Pl.pitch-=dy*s;Pl.pitch=Math.max(-1.5,Math.min(1.5,Pl.pitch))};
ui.addEventListener('touchstart',e=>{if(e.target.closest('#deathScreen')||e.target.closest('#roundEnd'))return;if(e.target.closest('.b')){e.preventDefault();return}e.preventDefault();for(const t of e.changedTouches){if(t.clientX<innerWidth*.4&&jt==null){jt=t.identifier;jc={x:t.clientX,y:t.clientY};js.hidden=false;js.style.left=t.clientX-50+'px';js.style.top=t.clientY-50+'px';jk.style.transform='none'}else if(lt2==null){lt2=t.identifier;lp={x:t.clientX,y:t.clientY}}}},{passive:false});
ui.addEventListener('touchmove',e=>{if(e.target.closest('#deathScreen')||e.target.closest('#roundEnd'))return;if(e.target.closest('.b')){e.preventDefault();return}e.preventDefault();for(const t of e.changedTouches){if(t.identifier==jt){let dx=(t.clientX-jc.x)/50,dy=(t.clientY-jc.y)/50;const l=Math.hypot(dx,dy);if(l>1){dx/=l;dy/=l}mv.x=dx;mv.y=-dy;jk.style.transform=`translate(${dx*30}px,${dy*30}px)`}else if(t.identifier==lt2){look(t.clientX-lp.x,t.clientY-lp.y);lp={x:t.clientX,y:t.clientY}}}},{passive:false});
const tend=e=>{for(const t of e.changedTouches){if(t.identifier==jt){jt=null;mv.x=mv.y=0;js.hidden=true}if(t.identifier==lt2)lt2=null}};ui.addEventListener('touchend',tend);ui.addEventListener('touchcancel',tend);
const controlReleases=new Map();function B(id,dn,up){const e=$('#'+id);let held=false,pointerId=null,lastPointer=null;const down=ev=>{ev.preventDefault();ev.stopPropagation();if(held)return;held=true;pointerId=ev.pointerId;lastPointer={x:ev.clientX,y:ev.clientY};e.classList.add('a');try{e.setPointerCapture(pointerId)}catch(_){}dn()};const move=ev=>{if(id!=='bF'||!held||ev.pointerId!==pointerId)return;ev.preventDefault();if(lastPointer){const dx=ev.clientX-lastPointer.x,dy=ev.clientY-lastPointer.y;if(dx||dy)look(dx,dy)}lastPointer={x:ev.clientX,y:ev.clientY}};const release=ev=>{if(!held)return;held=false;e.classList.remove('a');if(up)up();const pid=ev&&Number.isInteger(ev.pointerId)?ev.pointerId:pointerId;pointerId=null;lastPointer=null;if(pid!==null&&pid!==undefined&&e.hasPointerCapture&&e.hasPointerCapture(pid))try{e.releasePointerCapture(pid)}catch(_){}};controlReleases.set(id,release);e.addEventListener('pointerdown',down);e.addEventListener('pointermove',move);e.addEventListener('pointerup',release);e.addEventListener('pointercancel',release);e.addEventListener('lostpointercapture',release);}
B('bF',()=>{firing=true;fire()},()=>{firing=false;if(G()&&G().st.modes[G().mode%G().st.modes.length]!='burst')Pl.burst=0});B('bJ',()=>keys.sp=1,()=>keys.sp=0);B('bR',reload);B('bW',()=>setW(1-cur));B('bI',inspect);B('bS',()=>{aimOn=!aimOn});B('bG',grenade);B('bC',()=>crouch=!crouch);B('bX',()=>{sprintBtn=!sprintBtn;if(sprintBtn){crouch=false;aimOn=false}},()=>{});B('bQ',()=>{Pl.leanSel=Pl.leanSel==-1?0:-1},()=>{});B('bE',()=>{Pl.leanSel=Pl.leanSel==1?0:1},()=>{});B('bM',toggleMode);
B('bP',()=>{resetHeldInputs();run=false;Pl.act=null;resetWeaponPose();if(grenadeView)grenadeView.root.visible=false;menu.hidden=false;ui.hidden=true;show('m1');syncScreenBtn();$('#bPlay').textContent='CONTINUAR';document.exitPointerLock&&document.exitPointerLock()});
// Ações da tela de morte: o primeiro botão é um respawn, não reinicia a partida.
$('#bDeathRespawn').addEventListener('click',e=>{e.preventDefault();e.stopPropagation();if(!Pl.dead||MATCH.ended)return;respawnPlayer()});
$('#bDeathMenu').addEventListener('click',e=>{e.preventDefault();e.stopPropagation();resetHeldInputs();run=false;Pl.act=null;$('#deathScreen').hidden=true;$('#deathActions').hidden=true;menu.hidden=false;ui.hidden=true;show('m1');syncScreenBtn();$('#bPlay').textContent='JOGAR';document.exitPointerLock&&document.exitPointerLock()});

const KM={KeyW:'w',KeyA:'a',KeyS:'s',KeyD:'d',Space:'sp',ShiftLeft:'sh',KeyQ:'lq',KeyE:'le'};
addEventListener('keydown',e=>{if(KM[e.code])keys[KM[e.code]]=1;if(e.code==='KeyR')reload();if(e.code==='KeyF')inspect();if(e.code==='Digit1')setW(0);if(e.code==='Digit2')setW(1);if(e.code==='KeyG')grenade();if(e.code==='KeyC')crouch=!crouch;if(e.code==='KeyB')toggleMode();if(e.code==='KeyV')cycleZoom();if(e.code==='KeyX')setW(1-cur);if(e.code==='Escape')resetHeldInputs()});
addEventListener('keyup',e=>{if(KM[e.code])keys[KM[e.code]]=0});addEventListener('mousemove',e=>{if(document.pointerLockElement)look(e.movementX,e.movementY)});
addEventListener('mousedown',e=>{if(!run||e.target.closest('.b'))return;if(!document.pointerLockElement&&!('ontouchstart' in window)){ui.requestPointerLock();return}if(e.button==0){firing=true;fire()}if(e.button==2)aimOn=true});
addEventListener('mouseup',e=>{if(e.button===0){firing=false;Pl.burst=0}if(e.button===2)aimOn=false});addEventListener('contextmenu',e=>e.preventDefault());addEventListener('blur',resetHeldInputs);document.addEventListener('visibilitychange',()=>{if(document.hidden)resetHeldInputs()});document.addEventListener('pointerlockchange',()=>{if(!document.pointerLockElement&&!('ontouchstart' in window))resetHeldInputs()});
addEventListener('wheel',e=>{if(run)setW(1-cur)});
/* ========== MENU / LOADOUT 3D ========== */
let previewActive=false,previewScene=null,previewCam=null,previewWrap=null,previewRig=null,previewReq=0,previewYaw=.55,previewPitch=-.12,previewZoom=1,previewBase=1,loadoutSlot='p',gunType='all',gunQuery='';
const screenToggle=$('#screenToggle');
function placeScreenToggle(where){if(!screenToggle)return;const slot=$('#ldScreenSlot');if(where==='loadout'&&slot){slot.appendChild(screenToggle);screenToggle.classList.add('in-loadout');screenToggle.classList.remove('in-game')}else{document.body.appendChild(screenToggle);screenToggle.classList.remove('in-loadout');screenToggle.classList.toggle('in-game',where==='game')}}
const show=id=>{if(id!=='m4')leavePreview();['m1','m2','m3','m4'].forEach(k=>$('#'+k).hidden=k!=id);placeScreenToggle(id==='m4'?'loadout':'menu')};
document.querySelectorAll('[data-back]').forEach(b=>b.onclick=()=>show('m1'));
$('#bSkin').onclick=()=>{show('m2');grid()};$('#bCfg').onclick=()=>show('m3');
$('#bLoad').onclick=()=>{if(!inited)init();show('m4');enterPreview();renderLoadout()};
$('#sens').oninput=e=>cfg.sens=+e.target.value;$('#nb').oninput=e=>{cfg.bots=clampBots(e.target.value);e.target.value=cfg.bots;$('#nbCount').textContent=(cfg.bots/2)+' bots por lado · '+cfg.bots+' no total'};$('#mode').onchange=e=>cfg.mode=e.target.value;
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
$('#bLd').onclick=async()=>{const b=$('#bLd');b.textContent='APLICANDO...';b.disabled=true;try{Pl.act=null;if(inited&&run===false){await equipAll(true);WS.forEach(w=>w.skin=cfg.skin);silentNextStart=true}show('m1')}catch(e){b.textContent='ERRO AO APLICAR';console.error(e)}finally{b.disabled=false;if(!b.textContent.startsWith('ERRO'))b.textContent='APLICAR LOADOUT'}};
async function grid(){const Gd=$('#grid');Gd.innerHTML='';for(const s of SKINS_DB){const sk=await getSkin(s),d=document.createElement('div'),c=document.createElement('canvas');d.className='card'+(s.id==cfg.skin?' on':'');c.width=16;c.height=32;
 const g=c.getContext('2d'),k=sk.c.width/64,Dd=(a,b,w,h,x,y)=>g.drawImage(sk.c,a*k,b*k,w*k,h*k,x,y,w,h);Dd(8,8,8,8,4,0);Dd(40,8,8,8,4,0);Dd(20,20,8,12,4,8);Dd(44,20,4,12,0,8);Dd(36,52,4,12,12,8);Dd(4,20,4,12,4,20);Dd(20,52,4,12,8,20);
 d.append(c,s.name+(sk.c.width>64?' HD':''));d.onclick=()=>{cfg.skin=s.id;grid()};Gd.append(d)}}
$('#up').onchange=e=>{const f=e.target.files[0];if(!f)return;const r=new FileReader();r.onload=async()=>{const im=await imgLoad(r.result),s={id:'u'+Date.now(),name:f.name.replace(/\.png$/i,'').slice(0,12),src:r.result,slim:$('#slim').checked,hd:im.width>64};SKINS_DB.push(s);cfg.skin=s.id;grid()};r.readAsDataURL(f)};
// Tela cheia compartilhada: um único controle usa a mesma rotina de JOGAR em todas as telas.
const screenBtn=$('#screenBtn');
function fullscreenActive(){return !!(document.fullscreenElement||document.webkitFullscreenElement)}
async function enterAppFullscreen(){
 const root=document.documentElement;
 if(root.requestFullscreen)await root.requestFullscreen();
 else if(root.webkitRequestFullscreen)await root.webkitRequestFullscreen();
 try{if(window.screen&&screen.orientation&&screen.orientation.lock)await screen.orientation.lock('landscape')}catch(e){}
}
async function leaveAppFullscreen(){
 if(document.exitFullscreen)await document.exitFullscreen();
 else if(document.webkitExitFullscreen)await document.webkitExitFullscreen();
 try{if(window.screen&&screen.orientation&&screen.orientation.unlock)screen.orientation.unlock()}catch(e){}
}
function syncScreenBtn(){if(!screenBtn)return;const active=fullscreenActive();screenBtn.textContent=active?'▁ MINIMIZAR':'⛶ MAXIMIZAR';screenBtn.setAttribute('aria-label',active?'Minimizar/restaurar a tela':'Maximizar a tela');screenBtn.title=screenBtn.getAttribute('aria-label');screenBtn.dataset.fullscreen=active?'on':'off'}
async function toggleScreenSize(){try{if(fullscreenActive())await leaveAppFullscreen();else await enterAppFullscreen()}catch(e){console.warn('Tela cheia indisponível neste navegador:',e)}finally{syncScreenBtn()}}
if(screenBtn){screenBtn.addEventListener('click',toggleScreenSize);document.addEventListener('fullscreenchange',syncScreenBtn);document.addEventListener('webkitfullscreenchange',syncScreenBtn);syncScreenBtn()}
$('#bPlay').onclick=async()=>{const b=$('#bPlay');b.textContent='PREPARANDO PARTIDA...';if(!inited)init();if(AC&&AC.state==='suspended')AC.resume();if(!AC){AC=new(window.AudioContext||window.webkitAudioContext)();NB=AC.createBuffer(1,AC.sampleRate,AC.sampleRate);const d=NB.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1}try{await enterAppFullscreen()}catch(e){console.warn('Não foi possível ativar tela cheia ao iniciar:',e)}try{if(!WS[0]||WS[0].id!==cfg.ld.p.id||WS[1].id!==cfg.ld.s.id||JSON.stringify(WS[0].sel)!==JSON.stringify(cfg.ld.p.att)||JSON.stringify(WS[1].sel)!==JSON.stringify(cfg.ld.s.att)||WS[0].skin!==cfg.skin){await equipAll();WS.forEach(w=>w.skin=cfg.skin)}await beginMatch()}catch(e){b.textContent='ERRO: '+e.message;console.error(e);return}b.textContent='CONTINUAR';};
function returnToMainMenu(){run=false;resetHeldInputs();Pl.act=null;$('#roundEnd').hidden=true;$('#deathScreen').hidden=true;$('#deathActions').hidden=true;menu.hidden=false;ui.hidden=true;show('m1');syncScreenBtn();$('#bPlay').textContent='JOGAR';if(document.exitPointerLock)document.exitPointerLock()}
let roundTransitionBusy=false;
$('#bRematch').addEventListener('click',async e=>{e.preventDefault();e.stopPropagation();if(roundTransitionBusy)return;roundTransitionBusy=true;const b=$('#bRematch');b.disabled=true;b.textContent='INICIANDO...';try{resetHeldInputs();await beginMatch()}catch(err){console.error('Falha ao iniciar nova partida:',err);$('#roundEnd').hidden=false;b.textContent='TENTAR NOVAMENTE'}finally{roundTransitionBusy=false;b.disabled=false;if(run)b.textContent='NOVA PARTIDA'}});
$('#bMenu').addEventListener('click',e=>{e.preventDefault();e.stopPropagation();if(roundTransitionBusy)return;returnToMainMenu()});
