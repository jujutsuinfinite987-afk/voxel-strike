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
let ren,scene,cam,holder,run=false,inited=false,AC,NB,cur=0,aimOn=false,aimT=0,bobT=0,walkT=0,camBob=0,weatherLines=null,weatherOffsets=null,weatherY=null,mvAmt=0,firing=false,sprint=false,crouch=false,bloom=0,punch=0,sup=0,bt=0,seq=0,silentNextStart=false;
const clock=new T.Clock(),keys={},bots=[],fx=[],pool=[],bul=[],gren=[],crates=[],WS=[null,null],SK={},Pl={x:0,y:0,z:0,vy:0,hp:100,ar:50,gr:2,st:100,dead:false,k:0,d:0,yaw:0,pitch:0,rec:0,on:true,rt:0,shake:0,eye:1.62,fcd:0,act:null,burst:0,team:'A',carriedFlag:null,mortarKit:1,mortarOperatingId:null};
const mv={x:0,y:0},G=()=>WS[cur],rv=s=>new T.Vector3((Math.random()-.5)*s,Math.random()*s,(Math.random()-.5)*s),V=(x,y,z)=>new T.Vector3(x,y,z);
const NET={enabled:false,role:'',peer:null,conn:null,conns:new Map(),roster:new Map(),remotePlayers:new Map(),localId:'',hostId:'',peerId:'',roomId:'',roomRef:null,maxPlayers:2,slot:0,team:'A',started:false,mode:'slaughter',name:'Soldado',stateAcc:0,matchAcc:0,shotSeq:0,grenadeSeq:0,nextShotAt:new Map(),pendingRespawn:false,roomClosing:false,fsDb:null,fsApi:null,fsApp:null,fsPromise:null,roomsUnsub:null,roomsPruneTimer:null,roomsData:[],roomHeartbeatTimer:null};
let grenadeView=null,grenadeViewSkin=null;
const mortars=[],mortarShells=[],officialBlastFX=[],officialMuzzleFX=[],scorchPatches=[];let mortarModelPromise=null,mortarTexture=null,mortarProjectilePromise=null,mortarProjectileGeometry=null,mortarProjectileMaterial=null,mortarAudio={fire:null,load:null,distant:null},mortarPanelAcc=0,officialBlastAssets=null,officialBlastAssetsPromise=null,scorchTexture=null;
const BOT_MORTAR_AI={nextAt:{A:120,B:120},lastOperator:{A:null,B:null},shotsPerVisit:3,interval:120};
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
/* ========== MULTIPLAYER: AVATARES REMOTOS ========== */
function removeRemoteActor(id){const rp=NET.remotePlayers.get(id);if(!rp)return;if(rp.g){if(scene)scene.remove(rp.g);rp.g.traverse(o=>{if(o.geometry&&o.geometry.dispose)o.geometry.dispose()});if(rp.marker&&rp.marker.material)rp.marker.material.dispose();if(rp.gun)rp.gun.traverse(o=>{if(o.material)o.material.dispose()});if(rp.label&&rp.label.material){if(rp.label.material.map)rp.label.material.map.dispose();rp.label.material.dispose()}}NET.remotePlayers.delete(id)}
async function ensureRemoteActor(info){
 if(!info||!info.id||info.id===NET.localId)return null;
 let rp=NET.remotePlayers.get(info.id);
 if(!rp){rp={id:info.id,name:info.name||'Jogador',slot:info.slot||0,team:info.team||'B',x:MW*.75,z:MH*.5,y:0,tx:MW*.75,tz:MH*.5,ty:0,yaw:0,pitch:0,hp:100,ar:50,dead:false,phase:0,flashT:0,action:'',weapon:'',aim:false,sprint:false,crouch:false,moving:0,lean:0,grenades:2};NET.remotePlayers.set(info.id,rp)}
 rp.name=info.name||rp.name;rp.slot=info.slot??rp.slot;rp.team=info.team||rp.team;
 if(rp.g||rp.building||!scene)return rp;rp.building=true;
 try{const skinData=SKINS_DB.find(x=>x.id===info.skin)||SKINS_DB.find(x=>x.id===cfg.skin)||SKINS_DB[0],sk=await getSkin(skinData);if(!NET.remotePlayers.has(info.id)||NET.remotePlayers.get(info.id)!==rp)return rp;
  const g=makeChar(sk),marker=new T.Mesh(new T.BoxGeometry(.26,.14,.26),new T.MeshBasicMaterial({color:rp.team==='A'?0x399cff:0xff5555}));marker.position.set(0,2.28,0);g.add(marker);
  const gunMat=new T.MeshLambertMaterial({color:0x252a28}),gun=new T.Group(),barrel=new T.Mesh(new T.BoxGeometry(.055,.065,.62),gunMat),body=new T.Mesh(new T.BoxGeometry(.13,.15,.28),gunMat),stock=new T.Mesh(new T.BoxGeometry(.08,.1,.22),gunMat),muzzle=new T.Mesh(new T.SphereGeometry(.085,6,5),new T.MeshBasicMaterial({color:0xffb04a,transparent:true,opacity:.0}));
  barrel.position.set(-.05,-.5,.28);body.position.set(-.05,-.49,-.02);stock.position.set(-.05,-.49,-.24);muzzle.position.set(-.05,-.5,.62);muzzle.visible=false;gun.add(barrel,body,stock,muzzle);g.p.ra.add(gun);
  const c=document.createElement('canvas');c.width=256;c.height=96;const cx=c.getContext('2d');const tex=new T.CanvasTexture(c);tex.magFilter=T.LinearFilter;const label=new T.Sprite(new T.SpriteMaterial({map:tex,transparent:true,depthWrite:false}));label.scale.set(2.25,.84,1);label.position.set(0,3.02,0);g.add(label);
  scene.add(g);rp.g=g;rp.marker=marker;rp.gun=gun;rp.muzzle=muzzle;rp.label=label;rp.labelCanvas=c;rp.tx=rp.x;rp.ty=rp.y;rp.tz=rp.z;rp.teamColor=rp.team;rp.labelKey='';paintRemoteName(rp);
 }catch(e){console.warn('Falha ao criar avatar online:',e)}finally{rp.building=false}return rp;
}
function paintRemoteName(rp){if(!rp||!rp.label)return;const c=rp.labelCanvas||rp.label.material.map.image,ctx=c.getContext('2d'),weapon=TZ.idx[rp.weapon]?.name||rp.weapon||'SEM ARMA',action=rp.dead?'ELIMINADO':rp.action==='rl'||rp.action==='rm'?'RECARREGANDO':rp.action==='grenade'?'GRANADA':rp.action==='draw'?'TROCANDO ARMA':rp.action==='insp'?'INSPECIONANDO':rp.aim?'MIRANDO':rp.firing?'ATIRANDO':rp.sprint?'CORRENDO':rp.crouch?'AGACHADO':'EM COMBATE';ctx.clearRect(0,0,256,96);ctx.fillStyle='#081009e8';ctx.fillRect(0,0,256,96);ctx.strokeStyle=rp.team==='A'?'#399cff':'#ff5555';ctx.lineWidth=5;ctx.strokeRect(2,2,252,92);ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 24px Courier New';ctx.fillStyle='#fff';ctx.fillText(String(rp.name).slice(0,16),128,23);ctx.font='16px Courier New';ctx.fillStyle='#d4e0d0';ctx.fillText(String(weapon).slice(0,22),128,49);ctx.font='bold 13px Courier New';ctx.fillStyle=rp.dead?'#ff7777':rp.team==='A'?'#8ecbff':'#ffaaaa';ctx.fillText(action,128,70);ctx.fillStyle='#28332b';ctx.fillRect(28,82,200,7);ctx.fillStyle=rp.hp>50?'#76c95c':rp.hp>25?'#e2bb54':'#e65a52';ctx.fillRect(28,82,200*Math.max(0,Math.min(1,(rp.hp||0)/100)),7);rp.label.material.map.needsUpdate=true;rp.labelKey=[rp.name,rp.team,rp.weapon,rp.action,rp.aim,rp.firing,rp.sprint,rp.crouch,rp.dead,Math.round(rp.hp||0)].join('|');}
function updateRemoteActors(dt){for(const rp of NET.remotePlayers.values()){const g=rp.g;if(!g)continue;const a=Math.min(1,dt*13),progress=Math.max(0,Math.min(1,rp.actionProgress||0)),act=rp.action||'';g.position.lerp(V(rp.tx??rp.x,rp.ty??rp.y,rp.tz??rp.z),a);g.rotation.y=rp.yaw||0;g.rotation.x=rp.dead?-1.38:0;g.scale.y=rp.crouch?.82:1;rp.phase+=(rp.moving||0)*dt*(rp.sprint?12:8);const swing=Math.sin(rp.phase)*Math.min(1,rp.moving||0)*.58,reloadWave=Math.sin(progress*Math.PI*5)*.14;
  g.p.rl.rotation.x=-swing;g.p.ll.rotation.x=swing;
  if(act==='rl'||act==='rm'){g.p.ra.rotation.x=-1.08+reloadWave;g.p.la.rotation.x=.72-reloadWave*.5;g.p.la.rotation.z=.12}
  else if(act==='grenade'){g.p.ra.rotation.x=-1.2+Math.sin(progress*Math.PI)*.28;g.p.la.rotation.x=-.55-progress*.45;g.p.la.rotation.z=.25}
  else if(act==='draw'){g.p.ra.rotation.x=-1.35*(1-progress);g.p.la.rotation.x=.35*(1-progress)}
  else if(act==='insp'){g.p.ra.rotation.x=-.82+Math.sin(progress*Math.PI*2)*.18;g.p.ra.rotation.y=Math.sin(progress*Math.PI*2)*.35;g.p.head.rotation.y=Math.sin(progress*Math.PI*2)*.28}
  else if(act==='bolt'){g.p.ra.rotation.x=-.92+Math.sin(progress*Math.PI*3)*.18;g.p.la.rotation.x=.5}
  else{g.p.ra.rotation.x=rp.aim?-.48:rp.firing?-.72:-swing*.7;g.p.la.rotation.x=rp.aim?.65:swing*.7;g.p.la.rotation.z=0;g.p.ra.rotation.y=0;g.p.head.rotation.y=0}
  g.p.head.rotation.x=Math.max(-.8,Math.min(.8,-(rp.pitch||0)*.38));g.p.body.rotation.z=(rp.lean||0)*-.14;
  if(rp.marker&&rp.teamColor!==rp.team){rp.marker.material.color.set(rp.team==='A'?0x399cff:0xff5555);rp.teamColor=rp.team}
  const key=[rp.name,rp.team,rp.weapon,act,rp.aim,rp.firing,rp.sprint,rp.crouch,rp.dead,Math.round(rp.hp||0)].join('|');if(rp.label&&rp.labelKey!==key)paintRemoteName(rp);
  if(rp.muzzle){rp.flashT=Math.max(0,(rp.flashT||0)-dt);rp.muzzle.visible=rp.flashT>0||!!rp.firing;if(rp.muzzle.visible)rp.muzzle.material.opacity=rp.flashT>0?.95:.18}
  if(rp.gun){const type=TZ.idx[rp.weapon]?.type||'rifle';rp.gun.scale.set(type==='pistol'?.65:type==='shotgun'?1.2:1,type==='pistol'?.8:1,1);rp.gun.rotation.x=rp.aim?-.08:act==='rl'||act==='rm'?.16:0;const tint=TZ.idx[rp.weapon]?.tr||'#252a28';if(rp.gun.children[0]?.material)rp.gun.children[0].material.color.set(tint)}
  g.visible=true;
 }}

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
function init(){ren=new T.WebGLRenderer({antialias:false});ren.setPixelRatio(Math.min(devicePixelRatio,1.5));ren.domElement.style.position='fixed';ren.domElement.style.inset='0';ren.domElement.style.zIndex='0';ren.domElement.style.pointerEvents='none';document.body.prepend(ren.domElement);scene=new T.Scene();cam=new T.PerspectiveCamera(75,1,.03,220);cam.rotation.order='YXZ';scene.add(cam);
 holder=new T.Group();cam.add(holder);buildWorld();createFlags();loadOfficialExplosionAssets().catch(()=>{});onresize();addEventListener('resize',onresize);loop();inited=true}
function onresize(){if(previewActive){resizePreview();return}ren.setSize(innerWidth,innerHeight);cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix()}
function spawnPos(avoid,sideB){const team=sideB?'B':'A',sectors=SPAWN_POOLS[team].filter(a=>a.length),fallback=TR.filter(c=>sideB?c[0]>MW*.5:c[0]<=MW*.5),pool=sectors.length?sectors[Math.random()*sectors.length|0]:(fallback.length?fallback:TR),blockers=avoid.concat(mortars.map(m=>({x:m.x,z:m.z})));let best=null,bd=-1;for(let i=0;i<Math.min(32,pool.length*2);i++){const c=pool[Math.random()*pool.length|0],d=Math.min(150,...blockers.map(a=>Math.hypot(a.x-c[0],a.z-c[1])));if(d>bd){bd=d;best=c}}return best||[(sideB?MW*.75:MW*.25),roadCenter(sideB?MW*.75:MW*.25)]}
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
 if(instant){w.rig.cur=null;w.rig.update(0);if(holder){holder.position.set(0,0,0);holder.rotation.set(0,0,0);holder.visible=true}aimT=0;syncWeaponRoots();$('#bS').hidden=false;$('#dot').hidden=true;if(NET.started&&NET.role==='client')netSendHost({t:'state',state:localNetState()});return}
 const l=w.rig.play('draw');Pl.act={n:'draw',w,t:0,d:Math.max(.22,w.st.draw+.12)};if(l===0)Pl.act.fb=1;TZ.play(AC,w.st&&TZ.idx[w.id].snd.draw);$('#bS').hidden=false;$('#dot').hidden=true;if(NET.started&&NET.role==='client')netSendHost({t:'state',state:localNetState()})}
function endAct(){const a=Pl.act;Pl.act=null;if(a&&a.n=='bolt'){}}
function reload(){const w=G();if(!w||Pl.act||Pl.dead||w.a>=w.st.mag||w.r<=0)return;aimOn=false;firing=false;Pl.burst=0;const s=w.st,an=w.rig.an||{},hasShellSequence=!!(an.reload_intro&&an.reload_loop&&an.reload_end);
 if(s.rl.type==='manual'||hasShellSequence){startManual(w);return}const emp=w.a<=0,n=emp?'reload_empty':'reload_tactical',L=w.rig.play(n),fd=(s.rl.feed||{})[emp?'empty':'tactical']||1.5,cd=(s.rl.cooldown||{})[emp?'empty':'tactical']||2;
 Pl.act={n:'rl',w,t:0,d:Math.max(L,cd,fd+.12),feed:fd,emp,fb:!L};if(NET.started&&NET.role==='client')netSendHost({t:'state',state:localNetState()})}
function startManual(w){const an=w.rig.an||{},empty=w.a<=0&&!!an.reload_intro_empty,n=empty?'reload_intro_empty':'reload_intro',L=w.rig.play(n);Pl.act={n:'rm',w,t:0,d:L||.65,ph:'i',fb:!L};if(NET.started&&NET.role==='client')netSendHost({t:'state',state:localNetState()})}
function actUpdate(dt){const a=Pl.act;if(!a)return;a.t+=dt;const w=a.w;
 if(a.n=='rl'){if(!a.fed&&a.t>=a.feed){a.fed=1;const k=Math.min(w.st.mag+(a.emp?0:1)-w.a,w.r);w.a+=k;w.r-=k}if(a.t>=a.d){endAct()}}
 else if(a.n=='rm'){if(a.t>=a.d){if(a.ph==='e'){endAct();return}if(a.ph==='l'&&w.r>0&&w.a<w.st.mag){w.a++;w.r--}
   if(w.a<w.st.mag&&w.r>0&&!a.stop){a.ph='l';const L=w.rig.play('reload_loop');a.d=L||.62;a.t=0}else{a.ph='e';const L=w.rig.play('reload_end');a.d=L||.8;a.t=0}}}
 else if(a.n=='grenade'){const p=Math.min(1,a.t/a.d),up=Math.min(1,p/.28),open=Math.max(0,Math.min(1,(p-.28)/.25)),throwT=Math.max(0,Math.min(1,(p-.58)/.25)),ease=x=>x*x*(3-2*x);
  if(grenadeView){const q=ease(up),o=ease(open),th=ease(throwT);grenadeView.root.visible=true;grenadeView.root.position.set(.02+th*.34,-.08-q*.12+th*.2,-.05-th*.18);grenadeView.root.rotation.set(-.08+th*.45,.08+th*.38,-.16-th*.65);grenadeView.model.position.set(.22+o*.06,-.2+o*.08-th*.16,-.62+th*.2);grenadeView.model.rotation.set(.28-o*.3+th*.4,.15+o*.25,-.3+o*.25-th*.65);grenadeView.right.rotation.set(.12-th*.55,0,-.32-th*.55);grenadeView.left.visible=p>.2&&p<.68;grenadeView.left.rotation.set(.08+o*.5,0,.42-o*.9);const lever=grenadeView.model.userData.lever,pin=grenadeView.model.userData.pin;if(lever)lever.rotation.z=-o*.9;if(pin){pin.position.set(-o*.08,o*.18,o*.03);pin.rotation.z=o*1.5}}
  if(!a.thrown&&p>=.68){a.thrown=true;Pl.gr=Math.max(0,Pl.gr-1);NET.grenadeSeq++;const d=V(0,.18,-1).applyQuaternion(cam.quaternion).normalize(),from=cam.position.clone().addScaledVector(d,.62);if(NET.started){const packet={t:'grenade',seq:NET.grenadeSeq,origin:{x:from.x,y:from.y,z:from.z},dir:[d.x,d.y,d.z],speed:13};if(NET.role==='host'){throwGrenade(Pl.team,from,d,13,NET.localId,false);netBroadcast({t:'grenadeFx',from:NET.localId,team:Pl.team,origin:packet.origin,dir:packet.dir,speed:13})}else{netSendHost(packet);throwGrenade(Pl.team,from,d,13,NET.localId,true)}}else throwGrenade(Pl.team,from,d,13);if(grenadeView&&grenadeView.model.userData.pin)grenadeView.model.userData.pin.visible=false;tone(180,.09,.16,'square');feed('Granada lançada · '+Pl.gr+' restante(s)')}
  if(a.t>=a.d){if(grenadeView)grenadeView.root.visible=false;endAct();syncWeaponRoots();if(G()){const ww=G(),L=ww.rig.play('draw');Pl.act={n:'draw',w:ww,t:0,d:Math.max(.22,L||0),fb:!L}}}}
 else if(a.n=='bolt'||a.n=='draw'||a.n=='insp'){if(a.t>=a.d){if(a.n=='insp')w.rig.cur=null;endAct()}}}
function inspect(){const w=G();if(Pl.act||Pl.dead||!w)return;aimOn=false;const n=w.a<=0&&w.rig.an.inspect_empty?'inspect_empty':'inspect',L=w.rig.play(n);Pl.act={n:'insp',w,t:0,d:L||2,fb:!L};if(NET.started&&NET.role==='client')netSendHost({t:'state',state:localNetState()})}
function toggleMode(){const w=G();if(!w||w.st.modes.length<2)return;w.mode=(w.mode+1)%w.st.modes.length;tone(900,.05,.1);feed('MODO: '+w.st.modes[w.mode].toUpperCase())}
function cycleZoom(){const w=G();if(w&&w.st.zoom.length>1)w.zi=(w.zi+1)%w.st.zoom.length}
const aimInfo=w=>{const z=w.st.zoom[w.zi%w.st.zoom.length],sc=TZ.att[w.sel.scope];return{z,full:!!sc&&sc.scope!==false&&z>=2.4,dot:!!sc&&z<2.4}};
/* ========== TIRO / BALISTICA ========== */
const DK=3.2;
function recoilKick(w){const s=w.st,k=Pl.eyeCrouch?.6:1,ar=1-aimT*.35,p=s.rpk*s.rp*D2R*1.1*k*ar,y=(Math.random()-.5)*2*s.rpy*s.ry*D2R*.9*ar;Pl.pitch+=p;Pl.rec+=p*.55;Pl.yaw+=y;punch=Math.min(1,punch+.6);Pl.shake=Math.max(Pl.shake,.012*(w.st.dmg>12?2:1))}
function fire(){const w=G();if(Pl.mortarOperatingId||!w||Pl.dead||!run||Pl.act||Pl.fcd>0||sprint)return;if(w.a<=0){if(Pl.dryT<=0||!Pl.dryT){tone(300,.05,.15);Pl.dryT=.3}if(w.r>0)reload();return}
 const s=w.st,mode=s.modes[w.mode%s.modes.length];w.a--;Pl.fcd=mode=='burst'&&s.burst?60/(s.burst.bpm||900):60/s.rpm;if(mode=='burst'&&s.burst){Pl.burst++;if(Pl.burst>=s.burst.count){Pl.burst=0;Pl.fcd=Math.max(Pl.fcd,s.burst.min_interval||.3)}}
 const sil=s.silenced,sn=TZ.idx[w.id].snd;TZ.play(AC,sil&&sn.silence?sn.silence:sn.shoot,sil?.6:1,.97+Math.random()*.06)||snd(.16,.6,1400);
 w.rig.play('shoot');const moving=mvAmt>.1,ia=aimT>.85?s.inac.aim:Pl.eyeCrouch?s.inac.sneak:moving?s.inac.move:s.inac.stand,sp=(ia*.5+bloom)*D2R+(s.pellets>1?.035:0),origin=cam.position.clone(),dirs=[];
 for(let n=0;n<s.pellets;n++){const e=new T.Euler((Math.random()-.5)*2*sp,(Math.random()-.5)*2*sp,0,'YXZ'),d=V(0,0,-1).applyEuler(e).applyQuaternion(cam.quaternion).normalize();dirs.push(d.clone());const bp=origin.clone().addScaledVector(d,.5);if(NET.started&&NET.role==='client')spawnCosmeticBullet(bp,d,w.id);else newBullet(bp,d,s,0,w,1,undefined,Pl.team,NET.started?NET.localId:null)}
 if(NET.started){const pkt=makeShotPacket(origin,dirs,w);if(NET.role==='host')netBroadcast({t:'shotFx',from:NET.localId,weapon:pkt.weapon,origin:pkt.origin,dirs:pkt.dirs});else netSendHost(pkt)}
 bloom=Math.min(.05,bloom+.0035);recoilKick(w);if(!sil){flashT=.05}
 const sh=w.rig.shell&&s.type!='shotgun'||w.rig.shell;if(sh){const p=w.rig.root.localToWorld(w.rig.shell.clone()),r=V(Math.cos(Pl.yaw),0,-Math.sin(Pl.yaw));spawn(p,r.multiplyScalar(2.2).add(V(0,2.4,0)).add(rv(.6)),0xd4a017,1.4,.035,12,.4)}
 if(s.bolt=='manual_action'&&w.a>=0){const L=w.rig.play('bolt');Pl.act={n:'bolt',w,t:0,d:Math.max(L,s.boltT),delay:.25}; if(aimOn&&aimInfo(w).full){} }
 else if(w.a<=0&&w.r>0)setTimeout(()=>{if(!Pl.act&&G()==w)reload()},400)}
let flashT=0;
function newBullet(p,d,s,own,w,mulD=1,spd,team,shooterId=null){const meta=TZ.idx[w.id]||{},m=new T.Mesh(new T.BoxGeometry(.012,.012,.7),new T.MeshBasicMaterial({color:own?0xff9a60:(parseInt((meta.tr||'#ffd080').slice(1),16)),transparent:true,opacity:.9}));m.position.copy(p);scene.add(m);
 const speed=spd||s.speed;bul.push({p:p.clone(),v:d.clone().multiplyScalar(speed),s,own,m,pierce:s.pierce||1,tr:0,o0:p.clone(),dm:1,w,team:team||(own?null:Pl.team),mulD,shooterId})}
function stepBullet(b,dt,i){if(b.cosmetic){const dist=b.v.length()*dt;b.p.addScaledVector(b.v,dt);b.tr+=dist;b.m.position.copy(b.p);b.m.lookAt(b.p.clone().add(b.v));if(b.tr>(b.s.life||2)*(b.s.speed||260)*.55||b.p.y<-.5)return die(b,i);return false}const L=b.v.length()*dt,steps=Math.max(1,Math.ceil(L/1.5)),sd=dt/steps;
 for(let k=0;k<steps;k++){b.v.y-=b.s.grav*20*sd;const sl=b.v.length()*sd,d=b.v.clone().normalize(),o=b.p.clone();
  const r=rayWorld(o,d,sl),hit=hitEnemyActor(o,d,Math.min(r,sl),b.team);if(hit){b.p.addScaledVector(d,hit.dist);const dist=b.tr+hit.dist;if(hit.player){hurt(b.s.dmgAt(dist)*b.mulD*b.dm*DK*.6,b.o0,hit.head,b.team);return die(b,i)}if(hit.remote){const damage=b.s.dmgAt(dist)*b.mulD*b.dm*DK*(hit.head?(b.s.hs||1):1);if(b.s.expl)explode(b.p,b.s.expl.radius||4,(b.s.expl.damage||10)*DK,b.team);else damageRemotePlayer(hit.remote,damage,hit.head,b.p,b.v,b.team,b.shooterId);return die(b,i)}botHit(hit.bot,b,dist,hit.part==='head',b.p);if(--b.pierce<=0)return die(b,i);b.dm*=.6;b.p.addScaledVector(d,.5);continue}
  if(r<sl){b.p.addScaledVector(d,r);if(wallHit(b,d))b.p.addScaledVector(d,.35),b.dm*=.55;else return die(b,i);continue}
  if(b.team!==Pl.team){const dd=o.distanceTo(V(Pl.x,Pl.y+1,Pl.z));if(dd<2.2&&!b.wz){b.wz=1;sup=Math.min(1,sup+.35);snd(.1,.25,4000)}}
  b.p.addScaledVector(d,sl);b.tr+=sl;if(b.tr>b.s.life*b.s.speed*1.5||b.p.y<-.5)return die(b,i)}
 b.m.position.copy(b.p);b.m.lookAt(b.p.clone().add(b.v));return false}
function die(b,i){scene.remove(b.m);b.m.geometry.dispose();bul.splice(bul.indexOf(b),1);return true}
function rayWorld(o,d,range){for(let t=0;t<range;t+=.2){const x=o.x+d.x*t,y=o.y+d.y*t,z=o.z+d.z*t;if(y<0||hgt(x,z)>y)return t}return range}
const rc=new T.Raycaster();
function hitBots(o,d,range,team){const targets=[],limit=range+1.25,limit2=limit*limit;for(const b of bots){if(b.dead||b.team===team)continue;const dx=b.x-o.x,dz=b.z-o.z;if(dx*dx+dz*dz<=limit2)targets.push(b.g)}if(!targets.length)return null;rc.set(o,d);rc.near=0;rc.far=range;const h=rc.intersectObjects(targets,true)[0];if(!h)return null;let g=h.object;while(g.parent&&!g.p)g=g.parent;return{dist:h.distance,bot:bots.find(b=>b.g===g),part:h.object.userData.part}}
function rayPlayerHit(o,d,range,team){if(Pl.dead||Pl.team===team)return null;const center=V(Pl.x,Pl.y+1,Pl.z),t=center.clone().sub(o).dot(d);if(t<0||t>range)return null;const p=o.clone().addScaledVector(d,t),r=Math.hypot(p.x-Pl.x,p.z-Pl.z),h=Pl.eyeCrouch?CROUCH_HEIGHT:PLAYER_HEIGHT;if(r>.43||p.y<Pl.y+.08||p.y>Pl.y+h)return null;return{dist:t,player:true,head:p.y>Pl.y+h-.32}}
function rayRemotePlayerHit(o,d,range,team){if(!NET.started||NET.role!=='host')return null;let best=null;for(const rp of NET.remotePlayers.values()){if(rp.dead||rp.team===team)continue;const center=V(rp.x,rp.y+1,rp.z),t=center.clone().sub(o).dot(d);if(t<0||t>range||(best&&best.dist<=t))continue;const p=o.clone().addScaledVector(d,t),r=Math.hypot(p.x-rp.x,p.z-rp.z),h=rp.crouch?CROUCH_HEIGHT:PLAYER_HEIGHT;if(r>.48||p.y<rp.y+.08||p.y>rp.y+h)continue;best={dist:t,remote:rp,head:p.y>rp.y+h-.32}}return best}
function hitEnemyActor(o,d,range,team){let best=hitBots(o,d,range,team);const ph=rayPlayerHit(o,d,range,team);if(ph&&(!best||ph.dist<best.dist))best=ph;const rh=rayRemotePlayerHit(o,d,range,team);if(rh&&(!best||rh.dist<best.dist))best=rh;return best}
function wallHit(b,d,en){const p=b.p,c=cellC(p.x,p.z),pen=!en&&(c=='s'||c=='w'||c=='x'||c=='p')&&(b.s.pierce>1||b.s.dmg>=14||b.s.pellets==1&&b.s.dmg>=9&&c!='s');
 if(b.s.expl){explode(p,b.s.expl.radius||4,(b.s.expl.damage||10)*DK,b.team);return false}
 const col=c=='s'?0x8a7a55:c=='B'||c=='#'||c=='h'?0x999999:0x6e5b3d;burst(p,col,6,3.2,.05);decal(p,d);smoke(p,1,.4,0x888888);if(!pen)snd(.05,.2,2500);return pen}
function botHit(bt,b,dist,head,p){const d=b.s.dmgAt(dist)*b.dm*DK*(head?b.s.hs:1);if(b.s.expl){explode(p,b.s.expl.radius||4,(b.s.expl.damage||10)*DK,b.team);return}/* Tiros comuns causam dano e reação visual, mas não empurram fisicamente o NPC. */damageBot(bt,d,head,p,null,b.team,b.own===0)}
function damageBot(bt,d,head,p,vel,sourceTeam=null,playerSource=false){if(!bt||bt.dead||(sourceTeam&&sourceTeam===bt.team))return;bt.hp-=d;bt.alert=5;bt.stun=.18;burst(p,0xaa0000,head?16:9,4);if(vel){bt.kx=vel.x*.003;bt.kz=vel.z*.003}tone(head?1400:900,.06,.12,'triangle');if(playerSource)hit(head?2:1);
 if(bt.hp<=0&&!bt.dead){bt.dead=true;bt.rt=4.5;bt.g.rotation.x=-1.5;bt.action='';bt.actionTimer=0;bt.pendingBolt=false;bt.reloadPhase='';bt.reloadTimer=0;if(bt.weaponRig){bt.weaponRig.cur=null;bt.weaponRig.update(0)}if(bt.botFlash)bt.botFlash.visible=false;if(bt.carriedFlag)dropFlag(bt);if(sourceTeam)MATCH.score[sourceTeam]++;if(playerSource)Pl.k++;tone(500,.2,.14,'sine');feed((head?'☠ HEADSHOT — ':'')+'Soldado do lado '+bt.team+' eliminado');/* Eliminações não alteram o delta global: a partida segue em velocidade normal. */if(Math.random()<.12)setTimeout(()=>feed(MEME[Math.random()*MEME.length|0]),1500);checkMatchEnd()}}
function damageRemotePlayer(rp,d,head,p,vel,sourceTeam,shooterId=null){if(!NET.started||NET.role!=='host'||!rp||rp.dead||sourceTeam===rp.team)return;const armor=Math.min(rp.ar,d*.6);rp.ar=Math.max(0,rp.ar-armor);rp.hp-=d-armor;rp.flashT=.08;if(vel){rp.kx=vel.x*.003;rp.kz=vel.z*.003}burst(p,0xaa0000,head?14:8,3.5);if(rp.hp<=0){rp.hp=0;rp.dead=true;rp.rt=3;if(rp.carriedFlag)dropFlag(rp);if(sourceTeam)MATCH.score[sourceTeam]++;const killer=shooterId===NET.localId;if(killer)Pl.k++;tone(500,.2,.14,'sine');const notice=(head?'☠ HEADSHOT — ':'')+rp.name+' eliminado';feed(notice);netBroadcast({t:'feed',text:notice});}
 netBroadcast({t:'damage',id:rp.id,hp:rp.hp,ar:rp.ar,dead:rp.dead,score:{A:MATCH.score.A,B:MATCH.score.B}});if(rp.dead)checkMatchEnd()}
const MEME=['"É SÓ UM ARRANHÃO" — Soldado Pablo','Sargento: "ÀS ARMAS, SEUS SOLDADOS DE LATA"','Mensagem do QG: "avancem" (de novo)','"Natal vai acabar antes da guerra"','Chuva de lama detectada','Alguém esqueceu de fechar o portão da trincheira'];
function hurt(d,from,head,sourceTeam=null){if(Pl.dead)return;const ab=Math.min(Pl.ar,d*.6);Pl.ar-=ab;Pl.hp-=d-ab;Pl.shake=.07;punch=1;const e=$('#dmg');e.style.opacity=1;setTimeout(()=>e.style.opacity=0,250);snd(.1,.5,700);if(from){const a=Math.atan2(from.x-Pl.x,from.z-Pl.z);Pl.yaw+=Math.sin(a-Pl.yaw)*.02}
 if(Pl.hp<=0){Pl.mortarOperatingId=null;$('#mortarPanel').hidden=true;updateMortarProximity();Pl.hp=0;Pl.dead=true;Pl.d++;Pl.rt=3;if(sourceTeam&&sourceTeam!==Pl.team)MATCH.score[sourceTeam]++;dropFlag(Pl);resetHeldInputs();Pl.act=null;aimOn=false;resetWeaponPose();$('#deathScreen').hidden=false;$('#deathActions').hidden=true;document.exitPointerLock&&document.exitPointerLock();tone(620,.42,.025,'sine');if(NET.started&&NET.role==='host'){const notice='Lado '+(sourceTeam||'inimigo')+' eliminou '+(NET.name||'HOST');netBroadcast({t:'feed',text:notice})}checkMatchEnd()}if(NET.started&&NET.role==='host')netBroadcast({t:'damage',id:NET.localId,hp:Pl.hp,ar:Pl.ar,dead:Pl.dead,score:{A:MATCH.score.A,B:MATCH.score.B}})}
function explode(p,r,dmg,sourceTeam=null){
 playOfficialExplosionFX(p,r);
 lt.position.copy(p);lt.color.set(0xffaa55);lt.intensity=Math.min(7,3.2+r*.28);lt.userData.t=.18;
 snd(.7,1,500);snd(1.2,.7,200);
 if(NET.started&&NET.role==='host')netBroadcast({t:'blastFx',p:{x:p.x,y:p.y,z:p.z},radius:r});
 const dp=Math.hypot(p.x-Pl.x,p.y-Pl.y,p.z-Pl.z);if(sourceTeam&&sourceTeam!==Pl.team)Pl.shake=Math.max(Pl.shake,Math.min(.25,1.4/(dp+1)));if(dp<r&&!Pl.dead&&(!sourceTeam||sourceTeam!==Pl.team))hurt(dmg*(1-dp/r),p,false,sourceTeam);
 bots.forEach(b=>{if(b.dead||sourceTeam&&sourceTeam===b.team)return;const d=Math.hypot(b.x-p.x,b.y+1-p.y,b.z-p.z);if(d<r)damageBot(b,dmg*(1-d/r),false,V(b.x,b.y+1,b.z),V(b.x-p.x,0,b.z-p.z).multiplyScalar(30),sourceTeam,false)});if(NET.started&&NET.role==='host'){for(const rp of NET.remotePlayers.values()){if(rp.dead||sourceTeam&&sourceTeam===rp.team)continue;const d=Math.hypot(rp.x-p.x,rp.y+1-p.y,rp.z-p.z);if(d<r)damageRemotePlayer(rp,dmg*(1-d/r),false,V(rp.x,rp.y+1,rp.z),V(rp.x-p.x,0,rp.z-p.z).multiplyScalar(30),sourceTeam,null)}}
}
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
function throwGrenade(team,from,dir,spd,ownerId=null,cosmetic=false){const m=makeGrenadeModel(.82);if(m.userData.pin)m.userData.pin.visible=false;if(m.userData.lever)m.userData.lever.rotation.z=-.9;scene.add(m);gren.push({m,p:from.clone(),v:dir.clone().multiplyScalar(spd),t:2.4,team,ownerId,cosmetic});m.position.copy(from)}
function grenade(){if(Pl.gr<=0||Pl.dead||!run||Pl.act||!grenadeView)return;aimOn=false;firing=false;Pl.burst=0;const pin=grenadeView.model.userData.pin,lever=grenadeView.model.userData.lever;if(pin){pin.visible=true;pin.position.set(0,0,0);pin.rotation.set(0,0,0)}if(lever)lever.rotation.set(0,0,0);grenadeView.left.visible=true;Pl.act={n:'grenade',w:G(),t:0,d:1.22,thrown:false};if(NET.started&&NET.role==='client')netSendHost({t:'state',state:localNetState()});tone(260,.07,.11,'triangle')}
/* ========== MORTEIRO PORTADO DO SUPERB WARFARE (modelo Bedrock + GPL-3.0) ========== */
// O modelo Bedrock usa 16 unidades por bloco. Esta escala mantém a proporção original do mod.
const MORTAR_MODEL_SCALE=1/16;
const MORTAR_GROUND_OFFSET=.05293*MORTAR_MODEL_SCALE;
function mortarTexInfo(face,tw,th){if(!face||!face.uv||!face.uv_size)return null;return{u:+face.uv[0]||0,v:+face.uv[1]||0,uw:+face.uv_size[0]||0,vh:+face.uv_size[1]||0,tw,th}}
function mortarCubeGeometry(cube,tw,th){
 const sx=Math.max(.001,(cube.size[0]+(cube.inflate||0)*2)),sy=Math.max(.001,(cube.size[1]+(cube.inflate||0)*2)),sz=Math.max(.001,(cube.size[2]+(cube.inflate||0)*2));
 const geo=new T.BoxGeometry(sx,sy,sz),uv=geo.attributes.uv,faces=['east','west','up','down','south','north'];
 for(let f=0;f<6;f++){const info=Array.isArray(cube.uv)?{u:cube.uv[0]||0,v:cube.uv[1]||0,uw:sx,vh:sy,tw,th}:mortarTexInfo(cube.uv&&cube.uv[faces[f]],tw,th);if(!info)continue;
  for(let q=0;q<4;q++){const ix=f*4+q,ou=uv.getX(ix),ov=uv.getY(ix),u=(info.u+ou*info.uw)/tw,v=1-(info.v+(1-ov)*info.vh)/th;uv.setXY(ix,cube.m?1-u:u,v)}
 }
 uv.needsUpdate=true;return geo;
}
async function loadMortarProjectileModel(){
 if(mortarProjectileGeometry&&mortarProjectileMaterial)return{geometry:mortarProjectileGeometry,material:mortarProjectileMaterial};
 if(mortarProjectilePromise)return mortarProjectilePromise;
 mortarProjectilePromise=(async()=>{
  const [response,texture]=await Promise.all([
   fetch('models/mortar_shell.geo.json'),
   new Promise((resolve,reject)=>new T.TextureLoader().load('models/mortar_shell.png',resolve,undefined,reject))
  ]);
  if(!response.ok)throw new Error('Geometria original do projétil do morteiro indisponível');
  const raw=await response.json(),model=raw['minecraft:geometry']?.[0],bone=model?.bones?.[0],poly=bone?.poly_mesh;
  if(!poly||!Array.isArray(poly.polys))throw new Error('poly_mesh do projétil inválido');
  const pos=[],norm=[],uv=[];
  for(const face of poly.polys){
   let corners=face.slice();
   if(corners.length>3&&corners[0].every((v,i)=>v===corners[corners.length-1][i]))corners.pop();
   for(let i=1;i<corners.length-1;i++)for(const c of [corners[0],corners[i],corners[i+1]]){
    const p=poly.positions[c[0]],n=poly.normals[c[1]],t=poly.uvs[c[2]];
    pos.push(p[0]/16,p[1]/16,p[2]/16);norm.push(n[0],n[1],n[2]);uv.push(t[0],1-t[1]);
   }
  }
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));geometry.setAttribute('normal',new T.Float32BufferAttribute(norm,3));geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geometry.computeBoundingSphere();
  texture.magFilter=T.NearestFilter;texture.minFilter=T.NearestFilter;texture.generateMipmaps=false;texture.encoding=T.sRGBEncoding;
  const material=new T.MeshLambertMaterial({map:texture,transparent:true,alphaTest:.06,side:T.DoubleSide});
  mortarProjectileGeometry=geometry;mortarProjectileMaterial=material;return{geometry,material};
 })().catch(err=>{mortarProjectilePromise=null;console.warn('Projétil original do morteiro:',err);throw err});
 return mortarProjectilePromise;
}
async function loadMortarModel(){
 if(mortarModelPromise)return mortarModelPromise;
 mortarModelPromise=(async()=>{const response=await fetch('models/mortar.geo.json');if(!response.ok)throw new Error('Não foi possível carregar o modelo 3D do morteiro');const raw=await response.json();const model=raw['minecraft:geometry']?.[0];if(!model)throw new Error('Geometria do morteiro inválida');
  mortarTexture=await new Promise((resolve,reject)=>new T.TextureLoader().load('models/mortar.png',resolve,undefined,reject));mortarTexture.magFilter=T.NearestFilter;mortarTexture.minFilter=T.NearestFilter;mortarTexture.generateMipmaps=false;mortarTexture.encoding=T.sRGBEncoding;
  const material=new T.MeshLambertMaterial({map:mortarTexture,transparent:true,alphaTest:.08,side:T.DoubleSide});
  await loadMortarProjectileModel().catch(()=>null);
  return{model,material};})().catch(err=>{mortarModelPromise=null;console.warn('Modelo do morteiro:',err);throw err});return mortarModelPromise;
}
function makeMortarModel(data){const root=new T.Group(),bones=new Map(),tw=data.model.description.texture_width||64,th=data.model.description.texture_height||64;
 for(const def of data.model.bones||[]){const group=new T.Group();group.name=def.name;const pivot=def.pivot||[0,0,0],parentDef=(data.model.bones||[]).find(b=>b.name===def.parent),parentPivot=parentDef?.pivot||[0,0,0];group.position.set(pivot[0]-parentPivot[0],pivot[1]-parentPivot[1],pivot[2]-parentPivot[2]);if(def.rotation)group.rotation.set(def.rotation[0]*D2R,def.rotation[1]*D2R,def.rotation[2]*D2R,'XYZ');group.userData.restRotation=group.rotation.clone();bones.set(def.name,group);const parent=def.parent&&bones.get(def.parent);(parent||root).add(group);
  for(const cube of def.cubes||[]){const geo=mortarCubeGeometry(cube,tw,th),mesh=new T.Mesh(geo,data.material);mesh.castShadow=false;mesh.receiveShadow=false;mesh.frustumCulled=false;const origin=cube.origin,size=cube.size,cp=cube.pivot||pivot;
   if(cube.pivot||cube.rotation){const cg=new T.Group();cg.position.set(cp[0]-pivot[0],cp[1]-pivot[1],cp[2]-pivot[2]);if(cube.rotation)cg.rotation.set(cube.rotation[0]*D2R,cube.rotation[1]*D2R,cube.rotation[2]*D2R,'XYZ');mesh.position.set(origin[0]+size[0]/2-cp[0],origin[1]+size[1]/2-cp[1],origin[2]+size[2]/2-cp[2]);cg.add(mesh);group.add(cg)}else{mesh.position.set(origin[0]+size[0]/2-pivot[0],origin[1]+size[1]/2-pivot[1],origin[2]+size[2]/2-pivot[2]);group.add(mesh)}
  }
 }
 // Mantém exatamente a hierarquia Bedrock do Superb Warfare: shell e paotong
 // continuam como filhos de bone2. Reparentar shell quebra a animação original.
 const shell=bones.get('shell'),barrel=bones.get('paotong');
 if(barrel){
  const muzzle=new T.Object3D();muzzle.name='mortar_muzzle_anchor';
  // Ponta superior real do tubo no sistema local de paotong (unidades Bedrock).
  muzzle.position.set(.91605,4.85379,.685);barrel.add(muzzle);root.userData.muzzleAnchor=muzzle;
 }
 const requiredBones=['mortar','move_paoguan','bone2','shell','paotong','move_monitor','move_jiaojia','bone','dizuo'];
 const missingBones=requiredBones.filter(name=>!bones.has(name));
 if(missingBones.length)throw new Error('Modelo de morteiro incompleto; ossos ausentes: '+missingBones.join(', '));
 root.scale.setScalar(MORTAR_MODEL_SCALE);root.userData.bones=bones;root.userData.groundOffset=MORTAR_GROUND_OFFSET;
 if(shell){root.userData.shellBase={position:shell.position.clone(),scale:new T.Vector3(0,0,0)};shell.scale.set(0,0,0)}
 return root;
}
function mortarAudioPlay(kind){const src=kind==='fire'?'models/mortar_fire.ogg':kind==='distant'?'models/mortar_distant.ogg':'models/mortar_load.ogg';try{const a=new Audio(src);a.volume=kind==='fire'?.72:kind==='distant'?.62:.48;a.play().catch(()=>{})}catch(_){} }
/* Partículas oficiais do Superb Warfare: atlases exp_cloud, custom_flare e fire_star.
   Os PNGs originais e as definições JSON acompanham models/particles/superbwarfare/. */
function loadTextureFile(url){return new Promise((resolve,reject)=>new T.TextureLoader().load(url,resolve,undefined,reject))}
async function loadParticleFrames(prefix,count){return Promise.all(Array.from({length:count},(_,i)=>loadTextureFile(`models/particles/superbwarfare/${prefix}_${i}.png`)))}
function makeParticleAtlas(frames,cols){
 const rows=Math.ceil(frames.length/cols),w=frames[0].image.width,h=frames[0].image.height,canvas=document.createElement('canvas');
 canvas.width=w*cols;canvas.height=h*rows;const ctx=canvas.getContext('2d');ctx.imageSmoothingEnabled=false;
 frames.forEach((t,i)=>ctx.drawImage(t.image,(i%cols)*w,Math.floor(i/cols)*h,w,h));
 const texture=new T.CanvasTexture(canvas);texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter;texture.generateMipmaps=true;texture.encoding=T.sRGBEncoding;
 return{texture,cols,rows};
}
function setParticleAtlasFrame(texture,atlas,index){
 const col=index%atlas.cols,row=Math.floor(index/atlas.cols);
 texture.repeat.set(1/atlas.cols,1/atlas.rows);
 texture.offset.set(col/atlas.cols,(atlas.rows-1-row)/atlas.rows);
}
async function loadOfficialExplosionAssets(){
 if(officialBlastAssets)return officialBlastAssets;
 if(officialBlastAssetsPromise)return officialBlastAssetsPromise;
 officialBlastAssetsPromise=(async()=>{
  const [cloud,flare,smoke,stars,flash]=await Promise.all([
   loadParticleFrames('exp_cloud',12),
   loadParticleFrames('custom_flare',12),
   loadParticleFrames('generic',8),
   loadParticleFrames('fire_star',8),
   loadTextureFile('models/particles/superbwarfare/flare.png')
  ]);
  officialBlastAssets={
   cloud:makeParticleAtlas(cloud,4),
   flare:makeParticleAtlas(flare,4),
   smoke:makeParticleAtlas(smoke,4),
   stars:makeParticleAtlas(stars,4),
   flash
  };
  return officialBlastAssets;
 })().catch(err=>{officialBlastAssetsPromise=null;console.warn('Partículas oficiais do Superb Warfare:',err);throw err});
 return officialBlastAssetsPromise;
}
function makeOfficialSprite(atlas,p,size,blending=T.NormalBlending){
 const map=atlas.texture;
 const mat=new T.SpriteMaterial({map,transparent:true,depthWrite:false,opacity:1,blending,color:0xffffff});
 const sprite=new T.Sprite(mat);sprite.position.copy(p);sprite.scale.set(size,size,1);scene.add(sprite);
 return{sprite,mat,map,atlas};
}
function cleanupOfficialBlast(effect){
 for(const part of [effect.main,effect.smoke,effect.halo,effect.flash,...effect.sparks]){
  if(!part)continue;scene.remove(part.sprite);part.mat.dispose();
 }
 if(effect.maps)for(const atlas of Object.values(effect.maps))atlas.texture.dispose();
}
function cloneParticleAtlas(atlas){const texture=atlas.texture.clone();texture.needsUpdate=true;return{texture,cols:atlas.cols,rows:atlas.rows}}
function playOfficialExplosionFX(p,radius=7){
 if(!officialBlastAssets){
  loadOfficialExplosionAssets().catch(()=>{});
  // Fallback só enquanto os PNGs oficiais terminam de carregar.
  burst(p,0xffa34d,14,7,.09);smoke(p,8,2.4,0x514b42);return;
 }
 const tier=radius<=2.5?0:radius<=4.5?1:radius<=6?2:radius<=8?3:radius<=12?4:radius<=16?5:6;
 const scales=[.62,.78,.96,1.16,1.42,1.72,2.02],counts=[5,7,8,10,13,16,18],scale=scales[tier],now=performance.now();
 const maps={cloud:cloneParticleAtlas(officialBlastAssets.cloud),smoke:cloneParticleAtlas(officialBlastAssets.smoke),flare:cloneParticleAtlas(officialBlastAssets.flare),stars:cloneParticleAtlas(officialBlastAssets.stars)};
 const origin=p.clone(),main=makeOfficialSprite(maps.cloud,p.clone().add(V(0,.2,0)),radius*1.42);
 const smokeP=makeOfficialSprite(maps.smoke,p.clone().add(V(0,.35,0)),radius*1.18);
 const halo=makeOfficialSprite(maps.flare,p.clone().add(V(0,.28,0)),radius*1.30,T.AdditiveBlending);
 const flashAtlas={texture:officialBlastAssets.flash,cols:1,rows:1},flash=makeOfficialSprite(flashAtlas,p.clone(),radius*.92,T.AdditiveBlending);
 const sparks=[];
 for(let i=0;i<counts[tier];i++){
  const angle=Math.random()*Math.PI*2,up=.18+Math.random()*.82,speed=(2.8+Math.random()*5.8)*scale;
  const vel=V(Math.cos(angle)*speed,up*speed*.95,Math.sin(angle)*speed);
  const sp=makeOfficialSprite(maps.stars,p.clone().add(V(0,.25,0)),(.20+Math.random()*.18)*scale,T.AdditiveBlending);
  sparks.push({...sp,vel,life:.52+Math.random()*.58,total:.52+Math.random()*.58,seed:Math.random()*7});
 }
 officialBlastFX.push({origin,maps,main,smoke:smokeP,halo,flash,sparks,life:0,duration:1.42,scale,radius,started:now});
 // Limite rígido para dispositivos móveis: descarta os efeitos mais antigos primeiro.
 while(officialBlastFX.length>18){const old=officialBlastFX.shift();cleanupOfficialBlast(old)}
 if(lt){lt.position.copy(p);lt.color.set(0xffa85c);lt.intensity=Math.min(7,3.4+scale*1.7);lt.distance=radius*4;lt.userData.t=.2}
}
function playOfficialMortarMuzzleFX(p,direction){
 if(!officialBlastAssets)return;
 const atlas=cloneParticleAtlas(officialBlastAssets.cloud),part=makeOfficialSprite(atlas,p.clone(),1.8,T.AdditiveBlending);
 officialMuzzleFX.push({atlas,part,direction:direction?direction.clone().normalize():V(0,0,-1),life:0,duration:.46,size:1.8});
 while(officialMuzzleFX.length>12){const old=officialMuzzleFX.shift();scene.remove(old.part.sprite);old.part.mat.dispose();old.atlas.texture.dispose()}
}
function updateOfficialMuzzleFX(dt){
 for(let i=officialMuzzleFX.length-1;i>=0;i--){
  const e=officialMuzzleFX[i];e.life+=dt;const t=Math.min(1,e.life/e.duration);
  setParticleAtlasFrame(e.atlas.texture,e.atlas,Math.min(11,Math.floor(t*12)));
  e.part.sprite.position.addScaledVector(e.direction,dt*1.1);
  e.part.sprite.scale.setScalar(e.size*(.42+.8*t));e.part.mat.opacity=Math.max(0,.82*(1-t));
  if(e.life>=e.duration){scene.remove(e.part.sprite);e.part.mat.dispose();e.atlas.texture.dispose();officialMuzzleFX.splice(i,1)}
 }
}
function updateOfficialExplosionFX(dt){
 updateOfficialMuzzleFX(dt);
 for(let i=officialBlastFX.length-1;i>=0;i--){
  const e=officialBlastFX[i];e.life+=dt;const t=Math.min(1,e.life/e.duration);
  const cloudFrame=Math.min(11,Math.floor(t*12)),flareFrame=Math.min(11,Math.floor(Math.max(0,t-.05)/.95*12)),smokeFrame=Math.min(7,Math.floor(t*8));
  setParticleAtlasFrame(e.main.map,e.main.atlas,cloudFrame);
  setParticleAtlasFrame(e.smoke.map,e.smoke.atlas,smokeFrame);
  setParticleAtlasFrame(e.halo.map,e.halo.atlas,flareFrame);setParticleAtlasFrame(e.maps.stars.texture,e.maps.stars,Math.min(7,Math.floor(t*8)));
  const grow=Math.min(1,e.life/.20),fade=Math.max(0,1-Math.max(0,e.life-.82)/.60);
  e.main.sprite.position.copy(e.origin).add(V(0,.20+e.life*.25,0));e.main.sprite.scale.setScalar(e.radius*1.42*(.42+.76*grow));e.main.mat.opacity=fade;
  e.smoke.sprite.position.copy(e.origin).add(V(0,.3+e.life*.72,0));e.smoke.sprite.scale.setScalar(e.radius*1.18*(.48+.52*Math.min(1,e.life/.4)));e.smoke.mat.opacity=Math.max(0,.62*(1-e.life/1.42));
  e.halo.sprite.position.copy(e.origin).add(V(0,.28+e.life*.12,0));e.halo.sprite.scale.setScalar(e.radius*1.30*(.35+.65*grow));e.halo.mat.opacity=Math.max(0,.72-Math.max(0,e.life-.12)*.9);
  e.flash.sprite.scale.setScalar(e.radius*.92*(.25+Math.min(1,e.life/.08)));e.flash.mat.opacity=Math.max(0,.8-e.life/.18);
  for(let j=e.sparks.length-1;j>=0;j--){
   const s=e.sparks[j];s.life-=dt;s.vel.y-=13*dt;s.sprite.position.addScaledVector(s.vel,dt);
   const alpha=Math.max(0,s.life/s.total);s.mat.opacity=alpha;
   s.sprite.scale.setScalar((.20+.18*alpha)*e.scale);
   if(s.life<=0){scene.remove(s.sprite);s.mat.dispose();e.sparks.splice(j,1)}
  }
  if(e.life>=e.duration&&e.sparks.length===0){cleanupOfficialBlast(e);officialBlastFX.splice(i,1)}
 }
}
function makeScorchTexture(){
 if(scorchTexture)return scorchTexture;
 const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d'),cx=128,cy=128;
 g.clearRect(0,0,256,256);
 const grad=g.createRadialGradient(cx,cy,12,cx,cy,126);
 grad.addColorStop(0,'rgba(38,25,16,0.96)');grad.addColorStop(.35,'rgba(67,42,25,0.94)');
 grad.addColorStop(.66,'rgba(105,67,38,0.82)');grad.addColorStop(.84,'rgba(117,77,43,0.48)');grad.addColorStop(1,'rgba(117,77,43,0)');
 g.fillStyle=grad;g.fillRect(0,0,256,256);
 let seed=72819;const rnd=()=>{seed=(seed*16807)%2147483647;return(seed-1)/2147483646};
 for(let i=0;i<520;i++){const a=rnd()*Math.PI*2,r=Math.sqrt(rnd())*112,x=cx+Math.cos(a)*r,y=cy+Math.sin(a)*r;g.fillStyle=`rgba(${48+(rnd()*45|0)},${30+(rnd()*30|0)},${18+(rnd()*18|0)},${.08+rnd()*.25})`;const sz=1+rnd()*4;g.fillRect(x,y,sz,sz)}
 scorchTexture=new T.CanvasTexture(c);scorchTexture.magFilter=T.LinearFilter;scorchTexture.minFilter=T.LinearMipmapLinearFilter;scorchTexture.generateMipmaps=true;scorchTexture.encoding=T.sRGBEncoding;return scorchTexture;
}
function makeScorchGeometry(x,z,radius){
 const rings=8,segments=64,positions=[],uvs=[],indices=[];
 positions.push(x,hgt(x,z)+.045,z);uvs.push(.5,.5);
 for(let ring=1;ring<=rings;ring++){const rr=radius*ring/rings;for(let i=0;i<segments;i++){const a=i/segments*Math.PI*2,px=x+Math.cos(a)*rr,pz=z+Math.sin(a)*rr;positions.push(px,hgt(px,pz)+.045,pz);uvs.push(.5+Math.cos(a)*rr/(radius*2),.5+Math.sin(a)*rr/(radius*2))}}
 for(let i=0;i<segments;i++)indices.push(0,1+i,1+(i+1)%segments);
 for(let ring=1;ring<rings;ring++){const a0=1+(ring-1)*segments,b0=1+ring*segments;for(let i=0;i<segments;i++){const n=(i+1)%segments,a=a0+i,b=a0+n,c=b0+i,d=b0+n;indices.push(a,c,b,b,c,d)}}
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));geo.setIndex(indices);geo.computeVertexNormals();return geo;
}
function removeScorchPatch(patch){
 if(!patch)return;if(patch.mesh){scene.remove(patch.mesh);patch.mesh.geometry.dispose();patch.mesh.material.dispose()}
 const i=scorchPatches.indexOf(patch);if(i>=0)scorchPatches.splice(i,1);
}
function createScorchPatch(p,id,expiresAt=Date.now()+180000){
 if(!p||!Number.isFinite(p.x+p.y+p.z))return null;
 const existing=id&&scorchPatches.find(s=>s.id===id);if(existing){existing.expiresAt=expiresAt;return existing}
 const radius=6.1,geometry=makeScorchGeometry(p.x,p.z,radius),material=new T.MeshBasicMaterial({map:makeScorchTexture(),transparent:true,opacity:.86,depthWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2});
 const mesh=new T.Mesh(geometry,material);mesh.renderOrder=3;scene.add(mesh);
 const patch={id:id||('scorch-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,7)),x:p.x,z:p.z,radius,expiresAt:Number(expiresAt)||Date.now()+180000,mesh};
 scorchPatches.push(patch);return patch;
}
function updateScorchPatches(){
 const now=Date.now();
 for(const patch of [...scorchPatches]){
  const remaining=patch.expiresAt-now;if(remaining<=0){removeScorchPatch(patch);continue}
  patch.mesh.material.opacity=.86*Math.min(1,remaining/15000);
 }
}
function serializedScorches(){return scorchPatches.map(s=>({id:s.id,x:s.x,z:s.z,radius:s.radius,expiresAt:s.expiresAt}))}
function applyScorchSnapshot(list){
 if(!Array.isArray(list))return;const ids=new Set();
 for(const s of list){if(!s||!Number.isFinite(+s.x+ +s.z))continue;ids.add(s.id);createScorchPatch(V(+s.x,hgt(+s.x,+s.z),+s.z),s.id,+s.expiresAt)}
 for(const patch of [...scorchPatches])if(!ids.has(patch.id))removeScorchPatch(patch);
}

function mortarData(m){return{id:m.id,ownerId:m.ownerId,team:m.team,x:m.x,y:m.y,z:m.z,yaw:m.yaw,elevation:m.elevation,ammo:m.ammo,reloadUntil:m.reloadUntil||0,readyAt:m.readyAt||0,fireElapsed:m.fireElapsed>=0?m.fireElapsed:-1,spawn:!!m.spawn,intelligent:!!m.intelligent}}
function ensureMortarVisual(m){if(m.root||m.visualBuilding||!scene)return;m.visualBuilding=true;loadMortarModel().then(data=>{if(!mortars.includes(m))return;const root=makeMortarModel(data),bones=root.userData.bones;scene.add(root);m.root=root;m.bones=bones;syncMortarVisual(m)}).catch(()=>{m.visualFailed=true}).finally(()=>m.visualBuilding=false)}
function syncMortarVisual(m){
 if(!m)return;if(!m.root){ensureMortarVisual(m);return}
 if(!m.bones)return;
 const elevation=Number.isFinite(Number(m.elevation))?Number(m.elevation):45*D2R;
 // O renderer do mod gira o veículo/modelo inteiro no yaw (-entityYaw + 180°).
 // Assim tripé, base, tubo, visor e cartucho giram juntos, sem separar a base.
 m.root.position.set(m.x,m.y,m.z);m.root.rotation.set(0,Math.PI+m.yaw,0);m.root.scale.setScalar(MORTAR_MODEL_SCALE);
 const frame=m.bones&&m.bones.get('bone2');if(frame&&frame.userData.restRotation)frame.rotation.copy(frame.userData.restRotation);
 // No original, move_paoguan recebe a inclinação da peça inteira; paotong mantém a pose de repouso.
 const tubeMount=m.bones.get('move_paoguan');if(tubeMount)tubeMount.rotation.set(-elevation,0,0);
 const angleDeg=-elevation/D2R; // graus: usa a constante rad->graus já definida no motor
 const braceDeg=-2*(angleDeg-(10-angleDeg*.1));
 const brace=m.bones.get('move_jiaojia');if(brace)brace.rotation.set(braceDeg*D2R,0,0);
 const barrel=m.bones&&m.bones.get('paotong');if(barrel&&barrel.userData.restRotation)barrel.rotation.copy(barrel.userData.restRotation);
 const monitor=m.bones&&m.bones.get('move_monitor');if(monitor)monitor.visible=!!m.intelligent;
 // Animação original animation.main.fire: escala 0→1→0.8→1; depois o cartucho
 // desce 20 unidades Bedrock pelo tubo e permanece lá até os 1,5 s.
 const shell=m.bones.get('shell'),base=m.root.userData.shellBase;
 if(shell&&base){const e=m.fireElapsed;if(e<0||e>1.5){shell.scale.set(0,0,0);shell.position.copy(base.position)}else{
  let scale=0;
  if(e<.1667)scale=e/.1667;
  else if(e<.2917)scale=1-(.2*(e-.1667)/(.2917-.1667));
  else if(e<.375)scale=.8;
  else scale=1;
  if(e>=.2917&&e<.375)scale=.8+(.2*(e-.2917)/(.375-.2917));
  shell.scale.setScalar(Math.max(0,Math.min(1,scale)));shell.position.copy(base.position);
  if(e>.375)shell.position.y-=20*Math.min(1,(e-.375)/.5);
 }}
 m.root.updateMatrixWorld(true);
}
function createMortar(info){
 let m=mortars.find(x=>x.id===info.id),elapsed=Number(info.fireElapsed);
 if(m){Object.assign(m,info);m.spawn=!!info.spawn;if(Number.isFinite(elapsed)&&elapsed>=0){m.fireElapsed=elapsed;m.fireStartedAt=performance.now()-elapsed*1000}else if(elapsed<0){m.fireElapsed=-1;m.fireStartedAt=null;m.pendingShot=null}syncMortarVisual(m);return m}
 m={id:info.id,ownerId:info.ownerId,team:info.team||'A',x:info.x,y:info.y,z:info.z,yaw:info.yaw||0,elevation:info.elevation??.78,ammo:info.ammo??1,reloadUntil:info.reloadUntil||0,readyAt:info.readyAt||0,fireElapsed:Number.isFinite(elapsed)&&elapsed>=0?elapsed:-1,fireStartedAt:Number.isFinite(elapsed)&&elapsed>=0?performance.now()-elapsed*1000:null,pendingShot:null,spawn:!!info.spawn,root:null,bones:null};
 mortars.push(m);ensureMortarVisual(m);return m;
}
function clearMortarSystems(){for(const m of mortars)if(m.root){scene.remove(m.root);m.root.traverse(o=>{if(o.geometry)o.geometry.dispose()})}mortars.length=0;for(const s of mortarShells)if(s.mesh){scene.remove(s.mesh);disposeMortarShellMesh(s.mesh)}mortarShells.length=0;Pl.mortarOperatingId=null;$('#mortarPanel').hidden=true;$('#bT').hidden=true;$('#bT').classList.remove('a')}
function mortarById(id){return mortars.find(m=>m.id===id)||null}
// O morteiro só pode apontar para dentro do campo, num arco centrado na base adversária.
const MORTAR_AZIMUTH_LIMIT=.92, MORTAR_MIN_ELEVATION=20*D2R, MORTAR_MAX_ELEVATION=89*D2R, MORTAR_SPEED=51;
function mortarFacingYaw(m){const target=basePoint(m.team==='A'?'B':'A'),dx=target[0]-m.x,dz=target[1]-m.z;return Math.atan2(-dx,-dz)}
function mortarAngleDelta(a,b){return Math.atan2(Math.sin(a-b),Math.cos(a-b))}
// Ponto de saída calculado a partir do pivô e da ponta real do tubo paotong no geo.json.
// Isso mantém o projétil alinhado com o cano, mesmo quando a elevação ou o azimute mudam.
function mortarMuzzleTransform(m,yaw=m.yaw,elevation=m.elevation){
 // No disparo real usa o marcador preso ao osso paotong: assim o projétil nasce
 // exatamente na boca renderizada do cano, sem depender de uma posição aproximada.
 if(m.root&&m.root.userData.muzzleAnchor&&Math.abs(mortarAngleDelta(yaw,m.yaw))<1e-5&&Math.abs(elevation-m.elevation)<1e-5){
  m.root.updateMatrixWorld(true);const anchor=m.root.userData.muzzleAnchor;
  const position=anchor.getWorldPosition(new T.Vector3());
  const direction=new T.Vector3(0,1,0).applyQuaternion(anchor.getWorldQuaternion(new T.Quaternion())).normalize();
  return{position,direction};
 }
 // Preview de trajetória: transforma o pivô do cano seguindo a hierarquia Bedrock original.
 const X=V(1,0,0),Y=V(0,1,0);
 const local=V(.91605,4.85379,.685).add(V(-.91605,18.42302,-1.85197));
 local.applyAxisAngle(X,Math.PI/2).applyAxisAngle(X,-elevation).add(V(0,3.2,0)).applyAxisAngle(Y,Math.PI+yaw);
 const direction=V(0,1,0).applyAxisAngle(X,Math.PI/2).applyAxisAngle(X,-elevation).applyAxisAngle(Y,Math.PI+yaw).normalize();
 const position=local.multiplyScalar(MORTAR_MODEL_SCALE).add(V(m.x,m.y,m.z));
 return{position,direction};
}
function mortarTrajectoryInside(m,yaw,elevation,speed=MORTAR_SPEED){
 const muzzle=mortarMuzzleTransform(m,yaw,elevation),dir=muzzle.direction;
 const p=muzzle.position.clone().addScaledVector(dir,.16),v=dir.clone().multiplyScalar(speed),step=.035;
 for(let t=0;t<5.5;t+=step){v.y-=18*step;p.addScaledVector(v,step);const ix=Math.floor(p.x),iz=Math.floor(p.z),iy=Math.floor(p.y);
  if(!inWorld(ix,iz)||p.y<0)return false;
  if(p.y<=hgt(p.x,p.z)+.08)return true;
  if(iy>=HEIGHTS[iz][ix]&&staticProps.has(key3(ix,iz,iy)))return true;
 }
 return false;
}
function constrainMortarAim(m,desiredYaw,elevation,speed=MORTAR_SPEED){
 const center=mortarFacingYaw(m),raw=mortarAngleDelta(desiredYaw,center),offset=Math.max(-MORTAR_AZIMUTH_LIMIT,Math.min(MORTAR_AZIMUTH_LIMIT,raw));
 const el=Math.max(MORTAR_MIN_ELEVATION,Math.min(MORTAR_MAX_ELEVATION,elevation));let yaw=center+offset;
 if(mortarTrajectoryInside(m,yaw,el,speed))return{yaw,elevation:el,clamped:Math.abs(raw-offset)>.001};
 // Se a borda impedir o tiro, reduz o desvio lateral em direção ao centro do mapa.
 let lo=0,hi=Math.abs(offset),sign=Math.sign(offset)||1,best=center;
 for(let i=0;i<12;i++){const mid=(lo+hi)/2,candidate=center+sign*mid;if(mortarTrajectoryInside(m,candidate,el,speed)){best=candidate;lo=mid}else hi=mid}
 if(!mortarTrajectoryInside(m,best,el,speed)){
  let found=false;for(let i=0;i<=18;i++){const candidate=center+((i%2?1:-1)*Math.ceil(i/2)*.045);if(mortarTrajectoryInside(m,candidate,el,speed)){best=candidate;found=true;break}}
  if(!found)return{yaw:center,elevation:el,clamped:true,blocked:true};
 }
 return{yaw:best,elevation:el,clamped:true};
}
function stopWeaponForMortar(){firing=false;Pl.burst=0;aimOn=false;sprintBtn=false;sprint=false;for(const k of Object.keys(keys))keys[k]=0;mv.x=mv.y=0;}
function findSpawnMortarSpot(team){
 const base=basePoint(team),dir=team==='A'?1:-1,side=team==='A'?1:-1;
 // O morteiro fica no flanco da base, fora da faixa de circulação e dos pontos comuns de nascimento.
 const offsets=[[dir*5.5,side*10],[dir*7,side*9],[dir*4.5,side*12],[dir*8,side*11],[dir*6,-side*10],[dir*9,-side*8],[dir*4,-side*13]];
 const candidates=offsets.map(([dx,dz])=>[Math.floor(base[0]+dx)+.5,Math.floor(base[1]+dz)+.5]);
 for(let ring=8;ring<=17;ring+=1){candidates.push([Math.floor(base[0]+dir*6)+.5,Math.floor(base[1]+side*ring)+.5],[Math.floor(base[0]+dir*6)+.5,Math.floor(base[1]-side*ring)+.5])}
 for(const [x,z] of candidates){const y=hgt(x,z)+MORTAR_GROUND_OFFSET;if(validMortarPlacement(x,z,y))return{x,y,z}}
 return null;
}
function setupSpawnMortars(){
 // Uma peça em cada base, recuada para o flanco e apoiada em uma célula plana.
 for(const team of ['A','B']){
  const chosen=findSpawnMortarSpot(team);if(!chosen){console.warn('Não foi encontrado um piso plano para o morteiro do lado '+team);continue}
  const yaw=mortarFacingYaw({x:chosen.x,z:chosen.z,team});
  createMortar({id:'spawn-mortar-'+team,ownerId:'spawn-mortar-'+team,team,x:chosen.x,y:chosen.y,z:chosen.z,yaw,elevation:.785,ammo:1,reloadUntil:0,readyAt:0,spawn:true,intelligent:false});
 }
}
function mortarOwnerExists(ownerId){return mortars.some(m=>m.ownerId===ownerId)}
function mortarPlacementPoint(x,z,yaw){const px=Math.floor(x-Math.sin(yaw)*2.75)+.5,pz=Math.floor(z-Math.cos(yaw)*2.75)+.5;return{x:px,z:pz,y:hgt(px,pz)+MORTAR_GROUND_OFFSET}}
function validMortarPlacement(x,z,y){const i=Math.floor(x),j=Math.floor(z);if(!inWorld(i,j)||i<3||j<3||i>MW-4||j>MH-4)return false;const heights=[];for(const [dx,dz]of [[0,0],[-.38,0],[.38,0],[0,-.38],[0,.38],[-.27,-.27],[.27,-.27],[-.27,.27],[.27,.27]])heights.push(hgt(x+dx,z+dz));if(Math.max(...heights)-Math.min(...heights)>.05)return false;if(cellC(x,z)==='t'||cellC(x,z)==='d'||cellC(x,z)==='#')return false;for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++)for(let k=Math.floor(y);k<=Math.floor(y)+2;k++)if(staticProps.has(key3(i+dx,j+dz,k)))return false;return true}
function deployMortarFor(ownerId,team,x,z,yaw,broadcast=true){if(mortarOwnerExists(ownerId))return null;const p=mortarPlacementPoint(x,z,yaw);if(!validMortarPlacement(p.x,p.z,p.y))return null;const id='M-'+String(ownerId).replace(/[^a-zA-Z0-9_-]/g,'').slice(0,18)+'-'+Date.now().toString(36);const facing=mortarFacingYaw({x:p.x,z:p.z,team});const m=createMortar({id,ownerId,team,x:p.x,y:p.y,z:p.z,yaw:facing,elevation:.785,ammo:1});if(ownerId===NET.localId||ownerId==='local'){Pl.mortarKit=0;Pl.mortarOperatingId=id}if(broadcast&&NET.started&&NET.role==='host')netBroadcast({t:'mortarPlaced',m:mortarData(m)});return m}
function nearestFriendlyMortar(maxDistance=3.8){let best=null,dist=maxDistance;for(const m of mortars){if(m.team!==Pl.team)continue;const d=Math.hypot(m.x-Pl.x,m.z-Pl.z);if(d<dist){dist=d;best=m}}return best}
function updateMortarProximity(){const btn=$('#bT');if(!btn)return;const operating=!!Pl.mortarOperatingId,near=!Pl.dead&&!operating?nearestFriendlyMortar(3.8):null;btn.hidden=!operating&&!near;btn.textContent=operating?'SAIR':'MORTEIRO';btn.title=operating?'Sair do morteiro':'Aproxime-se para operar o morteiro';btn.classList.toggle('a',operating||!!near)}
function toggleMortar(){
 if(!run||Pl.dead)return;
 if(Pl.mortarOperatingId){Pl.mortarOperatingId=null;$('#mortarPanel').hidden=true;updateMortarProximity();feed('Você saiu do morteiro.');return}
 const near=nearestFriendlyMortar(3.8);
 if(!near){updateMortarProximity();return}
 stopWeaponForMortar();Pl.mortarOperatingId=near.id;$('#mortarPanel').hidden=false;updateMortarPanel();updateMortarProximity();feed('Morteiro operado · mantenha-se próximo da peça.');
}
function rotateMortar(yawDelta,elevDelta){const m=mortarById(Pl.mortarOperatingId);if(!m)return;const desired=m.yaw+yawDelta,el=Math.max(MORTAR_MIN_ELEVATION,Math.min(MORTAR_MAX_ELEVATION,m.elevation+elevDelta)),aim=constrainMortarAim(m,desired,el);m.yaw=aim.yaw;m.elevation=aim.elevation;syncMortarVisual(m);if(NET.started){if(NET.role==='host')netBroadcast({t:'mortarAim',id:m.id,yaw:m.yaw,elevation:m.elevation});else netSendHost({t:'mortarAimRequest',id:m.id,yaw:m.yaw,elevation:m.elevation})}updateMortarPanel();if(aim.blocked)feed('Mira limitada: essa trajetória sairia do campo.');}
function mortarRoundMesh(){
 let geometry,material,axis;
 if(mortarProjectileGeometry&&mortarProjectileMaterial){geometry=mortarProjectileGeometry.clone();material=mortarProjectileMaterial;axis=V(0,0,1)}
 else{geometry=new T.CylinderGeometry(.052,.062,.34,8,1);material=new T.MeshLambertMaterial({color:0x404b36});axis=V(0,1,0)}
 const mesh=new T.Mesh(geometry,material);mesh.userData.forwardAxis=axis;mesh.userData.sharedMaterial=material===mortarProjectileMaterial;return mesh;
}
function disposeMortarShellMesh(mesh){if(!mesh)return;if(mesh.geometry)mesh.geometry.dispose();if(mesh.material&&!mesh.userData.sharedMaterial)mesh.material.dispose()}
function spawnMortarShell(p,v,team,cosmetic=false){const mesh=mortarRoundMesh();mesh.position.copy(p);mesh.quaternion.setFromUnitVectors(mesh.userData.forwardAxis||V(0,1,0),v.clone().normalize());scene.add(mesh);mortarShells.push({mesh,p:p.clone(),v:v.clone(),team,cosmetic,life:5});return mesh}
function startMortarShot(m,ownerId,broadcast=true,speed=MORTAR_SPEED){
 if(!m||m.ammo<=0||m.pendingShot||Date.now()<(m.readyAt||0)||m.reloadUntil>Date.now())return false;
 const aim=constrainMortarAim(m,m.yaw,m.elevation,speed);if(aim.blocked||!mortarTrajectoryInside(m,aim.yaw,aim.elevation,speed))return false;
 m.yaw=aim.yaw;m.elevation=aim.elevation;syncMortarVisual(m);
 const muzzle=mortarMuzzleTransform(m,m.yaw,m.elevation),dir=muzzle.direction;
 const p=muzzle.position.clone().addScaledVector(dir,.16),v=dir.clone().multiplyScalar(speed);
 m.ammo--;m.readyAt=Date.now()+2200;m.fireElapsed=0;m.fireStartedAt=performance.now();
 m.pendingShot={p,v,team:m.team,ownerId,launchAt:m.fireStartedAt+1250,cosmetic:false};
 // Sequência original do mod: som de carga, munição entra no tubo e só então ocorre o disparo.
 mortarAudioPlay('load');syncMortarVisual(m);
 if(broadcast&&NET.started&&NET.role==='host')netBroadcast({t:'mortarFireStart',id:m.id,ammo:m.ammo});
 return true;
}
function completeMortarShot(m){
 const pending=m&&m.pendingShot;if(!pending)return;
 m.pendingShot=null;spawnMortarShell(pending.p,pending.v,pending.team,false);playOfficialMortarMuzzleFX(pending.p,pending.v);mortarAudioPlay('fire');
 if(NET.started&&NET.role==='host')netBroadcast({t:'mortarLaunch',id:m.id,ownerId:pending.ownerId,team:pending.team,p:{x:pending.p.x,y:pending.p.y,z:pending.p.z},v:{x:pending.v.x,y:pending.v.y,z:pending.v.z},ammo:m.ammo});
}
function fireMortar(){const m=mortarById(Pl.mortarOperatingId);if(!m)return;if(!mortarTrajectoryInside(m,m.yaw,m.elevation,MORTAR_SPEED)){feed('Disparo bloqueado: a trajetória sairia dos limites do mapa. Ajuste a elevação ou a direção.');return}if(m.ammo<=0){feed('Morteiro sem munição · use RECARREGAR.');return}if(Date.now()<(m.readyAt||0)||m.reloadUntil>Date.now()||m.pendingShot){feed('Morteiro recarregando...');return}if(NET.started&&NET.role==='client'){netSendHost({t:'mortarFireRequest',id:m.id,yaw:m.yaw,elevation:m.elevation});return}const owner=NET.started?NET.localId:'local';if(startMortarShot(m,owner,true))updateMortarPanel()}
function reloadMortar(){const m=mortarById(Pl.mortarOperatingId);if(!m)return;if(m.ammo>0){feed('Recarregue quando o tubo estiver vazio.');return}if(m.reloadUntil>Date.now()){feed('Recarga do morteiro em andamento...');return}if(NET.started&&NET.role==='client'){netSendHost({t:'mortarReloadRequest',id:m.id});return}m.reloadUntil=Date.now()+4200;mortarAudioPlay('load');if(NET.started&&NET.role==='host')netBroadcast({t:'mortarReload',id:m.id,reloadUntil:m.reloadUntil});feed('Recarregando morteiro · mantenha a posição.')}
function hostMortarActor(fromId){if(fromId===NET.localId)return Pl;return NET.remotePlayers.get(fromId)||null}
function hostHandleMortarPlace(fromId){if(!NET.started||NET.role!=='host')return;const a=hostMortarActor(fromId);if(!a||a.dead||mortarOwnerExists(fromId))return;const m=deployMortarFor(fromId,a.team,a.x,a.z,a.yaw||0,true);if(m&&fromId===NET.localId){Pl.mortarOperatingId=m.id;$('#mortarPanel').hidden=false;updateMortarPanel()}else if(m)netBroadcast({t:'feed',text:(NET.roster.get(fromId)?.name||'Jogador')+' posicionou um morteiro.'})}
function hostHandleMortarFire(fromId,packet){if(!NET.started||NET.role!=='host')return;const m=mortarById(packet.id),a=hostMortarActor(fromId);if(!m||!a||a.dead||a.team!==m.team||Math.hypot(a.x-m.x,a.z-m.z)>4.8)return;const desired=Number.isFinite(+packet.yaw)?+packet.yaw:m.yaw,el=Number.isFinite(+packet.elevation)?+packet.elevation:m.elevation,aim=constrainMortarAim(m,desired,el);m.yaw=aim.yaw;m.elevation=aim.elevation;if(!aim.blocked)startMortarShot(m,fromId,true)}
function hostHandleMortarAim(fromId,packet){if(!NET.started||NET.role!=='host')return;const m=mortarById(packet.id),a=hostMortarActor(fromId);if(!m||!a||a.dead||a.team!==m.team||Math.hypot(a.x-m.x,a.z-m.z)>4.8)return;const desired=Number.isFinite(+packet.yaw)?+packet.yaw:m.yaw,el=Number.isFinite(+packet.elevation)?+packet.elevation:m.elevation,aim=constrainMortarAim(m,desired,el);m.yaw=aim.yaw;m.elevation=aim.elevation;syncMortarVisual(m);netBroadcast({t:'mortarAim',id:m.id,yaw:m.yaw,elevation:m.elevation},fromId)}
function hostHandleMortarReload(fromId,packet){if(!NET.started||NET.role!=='host')return;const m=mortarById(packet.id),a=hostMortarActor(fromId);if(!m||!a||a.dead||a.team!==m.team||Math.hypot(a.x-m.x,a.z-m.z)>4.8||m.ammo>0||m.reloadUntil>Date.now())return;m.reloadUntil=Date.now()+4200;mortarAudioPlay('load');netBroadcast({t:'mortarReload',id:m.id,reloadUntil:m.reloadUntil})}
function applyMortarSnapshot(list){if(!Array.isArray(list))return;const ids=new Set();for(const d of list){if(!d||!d.id)continue;ids.add(d.id);const m=createMortar(d);if(Pl.mortarOperatingId===m.id)updateMortarPanel()}for(const m of [...mortars])if(!ids.has(m.id)){if(m.root){scene.remove(m.root);m.root.traverse(o=>{if(o.geometry)o.geometry.dispose()})}mortars.splice(mortars.indexOf(m),1)}}
function mortarImpactVisual(p,id,expiresAt){mortarAudioPlay('distant');createScorchPatch(p,id,Number(expiresAt)||Date.now()+180000)}
function mortarAimAtEnemyBase(m,team){
 const target=basePoint(team==='A'?'B':'A'),dx=target[0]-m.x,dz=target[1]-m.z,range=Math.max(1,Math.hypot(dx,dz));
 const elevation=.52,gravity=18,cos=Math.cos(elevation),muzzle=mortarMuzzleTransform(m,Math.atan2(-dx,-dz),elevation),effectiveRange=Math.max(1,range),startY=muzzle.position.y+.16*muzzle.direction.y,dy=hgt(target[0],target[1])-startY,denom=2*cos*cos*(effectiveRange*Math.tan(elevation)-dy),speed=Math.max(34,Math.min(60,Math.sqrt(denom>0?gravity*effectiveRange*effectiveRange/denom:3600)));
 m.yaw=Math.atan2(-dx,-dz);m.elevation=elevation;syncMortarVisual(m);
 return{target,range,speed,elevation,yaw:m.yaw};
}
function launchBotMortarRound(m){if(!m||m.ammo<=0||Date.now()<(m.readyAt||0)||m.reloadUntil>Date.now())return false;const aim=mortarAimAtEnemyBase(m,m.team);m.yaw=aim.yaw;m.elevation=aim.elevation;return startMortarShot(m,m.ownerId,true,aim.speed)}
function updateBotMortarAI(){
 if(!run||MATCH.ended||(NET.started&&NET.role!=='host'))return;
 const elapsed=300-MATCH.time;
 for(const team of ['A','B']){
  if(elapsed+1e-3<BOT_MORTAR_AI.nextAt[team])continue;
  const mortar=mortarById('spawn-mortar-'+team);if(!mortar||bots.some(b=>!b.dead&&b.team===team&&b.mortarMission))continue;
  const candidates=bots.filter(b=>!b.dead&&b.team===team&&!b.mortarMission&&(!b.action||b.action==='')&&b.ammo>0).sort((a,b)=>Math.hypot(a.x-mortar.x,a.z-mortar.z)-Math.hypot(b.x-mortar.x,b.z-mortar.z));
  let operator=candidates.find(b=>b!==BOT_MORTAR_AI.lastOperator[team])||candidates[0];
  if(!operator)continue;
  BOT_MORTAR_AI.lastOperator[team]=operator;
  operator.mortarMission={mortarId:mortar.id,stage:'approach',shotsLeft:BOT_MORTAR_AI.shotsPerVisit,pathTimer:0,nextShotAt:0,timer:0};
  BOT_MORTAR_AI.nextAt[team]+=BOT_MORTAR_AI.interval;
  feed('Lado '+team+': um soldado está operando o morteiro da base.');
 }
}
function updateBotMortarMission(b,dt){
 const mission=b.mortarMission,m=mortarById(mission&&mission.mortarId);if(!mission||!m){b.mortarMission=null;if(b.weaponMount)b.weaponMount.visible=true;return false;}
 const backX=m.x+Math.sin(m.yaw)*1.35,backZ=m.z+Math.cos(m.yaw)*1.35;let moving=0;
 if(mission.stage==='approach'){
  const d=Math.hypot(backX-b.x,backZ-b.z);
  if(d>1.05){mission.pathTimer-=dt;if(mission.pathTimer<=0||!b.wp||!b.wp.length){b.wp=path(b.x,b.z,backX,backZ);mission.pathTimer=.9}const wp=b.wp&&b.wp[0]||[backX,backZ];if(Math.hypot(wp[0]-b.x,wp[1]-b.z)<.72)b.wp.shift();else moving=botMoveToward(b,wp[0],wp[1],dt,3.0)}
  else{mission.stage='operate';mission.timer=1.35;b.wp=[];b.action='mortar';if(b.weaponMount)b.weaponMount.visible=false;}
 }else{
  b.yaw=Math.atan2(m.x-b.x,m.z-b.z);
  if(mission.stage==='operate'){
   if(b.weaponMount)b.weaponMount.visible=false;
   mission.timer-=dt;if(mission.timer<=0){const aim=mortarAimAtEnemyBase(m,b.team);mission.stage='fire';mission.nextShotAt=Date.now()+500;mission.target=aim.target;}
  }else if(mission.stage==='fire'){
   if(b.weaponMount)b.weaponMount.visible=false;
   if(m.ammo<=0){m.reloadUntil=Date.now()+4200;mortarAudioPlay('load');mission.stage='reload';mission.timer=4.25;}
   else if(Date.now()>=mission.nextShotAt&&launchBotMortarRound(m)){
    mission.shotsLeft--;mission.nextShotAt=Date.now()+3100;
    if(mission.shotsLeft<=0){mission.stage='withdraw';mission.timer=1.35;}
   }
  }else if(mission.stage==='reload'){
   if(b.weaponMount)b.weaponMount.visible=false;
   mission.timer-=dt;if(mission.timer<=0){mission.stage='fire';mission.nextShotAt=Date.now()+500;}
  }else if(mission.stage==='withdraw'){
   mission.timer-=dt;if(mission.timer<=0){b.mortarMission=null;b.action='';b.wp=[];b.inspectCooldown=12;if(b.weaponMount)b.weaponMount.visible=true;return false;}
  }
 }
 // Pose de operador: soldado fica atrás da peça, inclina o tronco e usa as duas mãos nos controles.
 if(b.weaponMount)b.weaponMount.visible=mission.stage==='approach';
 b.t+=dt*(moving?8.5:1.6);const phase=b.t,bob=(.012+Math.abs(Math.cos(phase*2))*.025)*(moving?1:0)+Math.sin(bt*1.7+b.t)*.006;
 b.g.position.set(b.x,b.y,b.z);b.g.rotation.y=b.yaw;b.g.p.rl.rotation.x=moving?Math.sin(phase)*.5:.52;b.g.p.ll.rotation.x=moving?-Math.sin(phase)*.5:.52;
 b.g.p.body.position.y=12*PX+bob;b.g.p.body.rotation.x=mission.stage==='approach'?.04:-.14;b.g.p.head.rotation.x=.08;
 if(mission.stage!=='approach'){
  botSetArmToward(b.g.p.ra,V(-.12,1.02,.52));botSetArmToward(b.g.p.la,V(.12,1.02,.52));
 }else if(b.weaponMount){botPoseWeaponArms(b)}
 grav(b,dt);return true;
}
let mortarRuntimeErrorAt=0;
function updateMortarSystemsSafe(dt){
 try{updateMortarSystems(dt)}catch(err){
  console.error('Falha isolada no subsistema do morteiro:',err);
  const now=Date.now();
  if(now-mortarRuntimeErrorAt>4000){mortarRuntimeErrorAt=now;feed('Falha no morteiro: '+(err&&err.message||err));}
 }
}
function updateMortarSystems(dt){
 updateBotMortarAI();
 const now=performance.now(),wallNow=Date.now();
 for(const m of mortars){
  if(m.fireStartedAt!=null){m.fireElapsed=Math.max(0,(now-m.fireStartedAt)/1000);if(m.pendingShot&&m.fireElapsed>=1.25)completeMortarShot(m);if(m.fireElapsed>1.5){m.fireElapsed=-1;m.fireStartedAt=null}}
  if(m.reloadUntil&&wallNow>=m.reloadUntil){m.ammo=1;m.reloadUntil=0}
  syncMortarVisual(m);
 }
 for(let i=mortarShells.length-1;i>=0;i--){
  const sh=mortarShells[i];sh.life-=dt;sh.v.y-=18*dt;sh.p.addScaledVector(sh.v,dt);sh.mesh.position.copy(sh.p);sh.mesh.quaternion.setFromUnitVectors(sh.mesh.userData.forwardAxis||V(0,1,0),sh.v.clone().normalize());
  const ix=Math.floor(sh.p.x),iz=Math.floor(sh.p.z),ik=Math.floor(sh.p.y),outside=!inWorld(ix,iz),ground=outside?BASE_Y:hgt(sh.p.x,sh.p.z),hitTerrain=sh.p.y<=ground+.08,hitProp=!outside&&ik>=HEIGHTS[iz][ix]&&staticProps.has(key3(ix,iz,ik));
  if(outside){scene.remove(sh.mesh);disposeMortarShellMesh(sh.mesh);mortarShells.splice(i,1);continue}
  if(hitTerrain||hitProp||sh.life<=0){
   const p=V(sh.p.x,Math.max(0,sh.p.y),sh.p.z);scene.remove(sh.mesh);disposeMortarShellMesh(sh.mesh);mortarShells.splice(i,1);
   if(!sh.cosmetic){
    mortarAudioPlay('distant');explode(p,8,100,sh.team);
    const patchId='scorch-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,7),expiresAt=Date.now()+180000;
    createScorchPatch(p,patchId,expiresAt);
    if(NET.started&&NET.role==='host')netBroadcast({t:'mortarImpact',id:patchId,p:{x:p.x,y:p.y,z:p.z},expiresAt,team:sh.team});
   }
  }
 }
 updateScorchPatches();mortarPanelAcc-=dt;if(mortarPanelAcc<=0){mortarPanelAcc=.16;updateMortarPanel()}
}
function updateMortarPanel(){const panel=$('#mortarPanel');if(!panel)return;updateMortarProximity();const m=mortarById(Pl.mortarOperatingId);if(!m){panel.hidden=true;return}panel.hidden=false;const deg=Math.round(m.elevation*180/Math.PI),range=Math.round(MORTAR_SPEED*MORTAR_SPEED*Math.sin(2*m.elevation)/18),reload=m.reloadUntil>Date.now(),blocked=!mortarTrajectoryInside(m,m.yaw,m.elevation,MORTAR_SPEED);$('#mortarInfo').textContent=`MUNIÇÃO ${m.ammo}/1  ·  ELEVAÇÃO ${deg}°  ·  ALCANCE ~${range}m · ARCO INTERNO`+(blocked?' · TRAJETÓRIA BLOQUEADA':'')+(reload?'  ·  RECARREGANDO':'');$('#mortarFire').disabled=reload||blocked||Date.now()<(m.readyAt||0)||m.ammo<=0;$('#mortarReload').disabled=reload||m.ammo>0}

function updGren(dt){for(let i=gren.length-1;i>=0;i--){const g=gren[i];g.t-=dt;g.v.y-=14*dt;const n=g.p.clone().addScaledVector(g.v,dt);
 if(hgt(n.x,n.z)>n.y-.05){if(hgt(n.x,g.p.z)>n.y-.05)g.v.x*=-.45;if(hgt(g.p.x,n.z)>n.y-.05)g.v.z*=-.45;if(hgt(g.p.x,g.p.z)<=g.p.y-.05&&n.y<=hgt(n.x,n.z)){n.y=hgt(n.x,n.z)+.05;g.v.y*=-.35;g.v.x*=.7;g.v.z*=.7}else n.copy(g.p)}
 g.p.copy(n);g.m.position.copy(g.p);g.m.rotation.x+=dt*8;g.m.rotation.z+=dt*4;if(g.t<=0){scene.remove(g.m);gren.splice(i,1);if(!g.cosmetic){explode(g.p,7,150,g.team);if(NET.started&&NET.role==='host')netBroadcast({t:'grenadeExplode',p:{x:g.p.x,y:g.p.y,z:g.p.z}})}}}}
/* ========== EQUIPES, BANDEIRAS E IA ========== */
const BOT_WEAPON_IDS=['ak47','deagle','spas_12','kar98'];
const BOT_WEAPON_TEMPLATES=new Map(),BOT_WEAPON_DETAIL_LIMIT=26;
function botDetailedWeaponCount(){let count=0;for(const b of bots)if(b&&b.weaponRig)count++;return count}
const BOT_PROXY_GEOMETRY=new Map(),BOT_FLASH_PROXY_GEOMETRY=new T.SphereGeometry(.055,6,5),BOT_FLASH_DETAIL_GEOMETRY=new T.SphereGeometry(.075,6,5),BOT_PROXY_MATERIALS={
 metal:new T.MeshLambertMaterial({color:0x252a29}),dark:new T.MeshLambertMaterial({color:0x111615}),rubber:new T.MeshLambertMaterial({color:0x171b19}),wood:new T.MeshLambertMaterial({color:0x684a2e}),woodLight:new T.MeshLambertMaterial({color:0x89633c}),sight:new T.MeshLambertMaterial({color:0x474d49}),flash:new T.MeshBasicMaterial({color:0xffbd55})
};
async function prepareBotWeaponTemplates(){
 await Promise.all(BOT_WEAPON_IDS.map(id=>TZ.load(id)));
 // O mesmo banco de áudio usado pelo jogador alimenta tiro, ferrolho e recargas dos NPCs.
 if(AC)await Promise.all(BOT_WEAPON_IDS.map(id=>Promise.resolve(TZ.snd(id,AC)).catch(()=>{})));
 for(const id of BOT_WEAPON_IDS){if(BOT_WEAPON_TEMPLATES.has(id))continue;const data=TZ.g[id];if(!data)throw new Error('Modelo NPC não encontrado: '+id);const rig=new TZ.Rig(data.geo,data.tex,data.anim);TZ.mount(rig,id,{},null);rig.update(0);BOT_WEAPON_TEMPLATES.set(id,rig)}
}
function cloneBotWeaponRig(template){
 const root=template.root.clone(true),bones={};
 root.traverse(o=>{const src=o.name&&template.bones[o.name];if(!src)return;bones[o.name]=o;o.userData=o.userData||{};o.userData.rp=src.userData.rp.clone();o.userData.rq=src.userData.rq.clone();o.position.copy(o.userData.rp);o.quaternion.copy(o.userData.rq);o.scale.set(1,1,1)});
 const rig=Object.create(TZ.Rig.prototype);Object.assign(rig,{root,bones,an:template.an,hide:new Set(template.hide),cur:null,t:0,onSnd:null,lastPose:null});rig.update(0);return rig;
}
function botProxyMat(name){return BOT_PROXY_MATERIALS[name]||BOT_PROXY_MATERIALS.metal}
function botProxyPart(root,name,size,pos,material='metal',rot=null){const key=size.join(':');let geo=BOT_PROXY_GEOMETRY.get(key);if(!geo){geo=new T.BoxGeometry(size[0],size[1],size[2]);BOT_PROXY_GEOMETRY.set(key,geo)}const m=new T.Mesh(geo,botProxyMat(material));m.name=name;m.position.set(pos[0],pos[1],pos[2]);if(rot)m.rotation.set(rot[0],rot[1],rot[2]);root.add(m);return m}
function makeBotProxyWeapon(id){
 const root=new T.Group(),parts={};
 if(id==='deagle'){
  parts.slide=botProxyPart(root,'slide',[.105,.105,.31],[0,.025,.035],'metal');botProxyPart(root,'barrel',[.055,.055,.20],[0,.025,.245],'dark');botProxyPart(root,'frame',[.09,.075,.25],[0,-.045,.025],'sight');parts.mag=botProxyPart(root,'magazine',[.07,.15,.09],[0,-.135,-.055],'dark');botProxyPart(root,'grip',[.085,.19,.12],[0,-.15,-.075],'rubber',[.18,0,0]);botProxyPart(root,'sight-rear',[.08,.035,.035],[0,.095,-.09],'dark');
 }else if(id==='spas_12'){
  botProxyPart(root,'stock',[.105,.13,.29],[0,-.005,-.29],'rubber');botProxyPart(root,'receiver',[.14,.13,.25],[0,0,-.005],'metal');parts.barrel=botProxyPart(root,'barrel',[.052,.052,.52],[0,.035,.36],'dark');parts.pump=botProxyPart(root,'pump',[.11,.105,.23],[0,-.015,.23],'rubber');botProxyPart(root,'tube',[.055,.055,.40],[0,-.075,.31],'metal');parts.bolt=botProxyPart(root,'bolt',[.075,.055,.09],[.085,.045,-.02],'sight');
 }else if(id==='kar98'){
  parts.stock=botProxyPart(root,'wood-stock',[.11,.15,.62],[0,-.015,-.07],'wood');botProxyPart(root,'receiver',[.125,.09,.23],[0,.045,.09],'metal');parts.barrel=botProxyPart(root,'barrel',[.042,.042,.58],[0,.065,.44],'dark');parts.bolt=botProxyPart(root,'bolt',[.075,.055,.12],[.085,.08,.07],'metal');botProxyPart(root,'bolt-handle',[.035,.04,.10],[.12,.055,.09],'dark');botProxyPart(root,'front-sight',[.045,.065,.035],[0,.105,.68],'sight');botProxyPart(root,'rear-sight',[.06,.045,.04],[0,.105,.15],'sight');
 }else{
  parts.stock=botProxyPart(root,'stock',[.09,.115,.28],[0,-.005,-.29],'wood');botProxyPart(root,'receiver',[.135,.12,.28],[0,.005,-.005],'metal');botProxyPart(root,'handguard',[.105,.09,.20],[0,.005,.225],'woodLight');parts.barrel=botProxyPart(root,'barrel',[.042,.042,.42],[0,.035,.43],'dark');parts.mag=botProxyPart(root,'magazine',[.095,.20,.13],[0,-.14,.015],'dark',[.12,0,0]);botProxyPart(root,'grip',[.07,.16,.085],[0,-.13,-.12],'rubber');botProxyPart(root,'rear-sight',[.06,.035,.045],[0,.095,-.07],'sight');botProxyPart(root,'front-sight',[.045,.06,.035],[0,.085,.62],'sight');
 }
 const flash=new T.Mesh(BOT_FLASH_PROXY_GEOMETRY,botProxyMat('flash'));flash.position.set(0,.035,id==='deagle'?.36:.72);flash.visible=false;root.add(flash);parts.flash=flash;return{root,parts};
}
const BOT_ARM_DOWN=new T.Vector3(0,-1,0);
const BOT_RIGHT_GRIP_TARGET=new T.Vector3(-.22,1.20,.42);
function botWorldLocal(g,obj){const w=new T.Vector3();obj.getWorldPosition(w);return g.worldToLocal(w)}
function botSetArmToward(pivot,target){if(!pivot||!target)return;const d=target.clone().sub(pivot.position),len=d.length();if(len<.02)return;d.normalize();pivot.quaternion.setFromUnitVectors(BOT_ARM_DOWN,d);pivot.scale.set(1,Math.max(.72,Math.min(1.42,len/.75)),1)}
function botAlignDetailedWeapon(b){
 const r=b.weaponRig;if(!r||!r.bones.lefthand||!r.bones.righthand)return;
 b.g.updateMatrixWorld(true);
 const l=botWorldLocal(b.g,r.bones.lefthand),rr=botWorldLocal(b.g,r.bones.righthand),rightShoulder=b.g.p.ra.position,leftShoulder=b.g.p.la.position;
 const direct=l.distanceTo(rightShoulder)+rr.distanceTo(leftShoulder),swapped=rr.distanceTo(rightShoulder)+l.distanceTo(leftShoulder);
 b.weaponRightBone=direct<=swapped?'lefthand':'righthand';b.weaponLeftBone=b.weaponRightBone==='lefthand'?'righthand':'lefthand';
 const current=botWorldLocal(b.g,r.bones[b.weaponRightBone]),offset=BOT_RIGHT_GRIP_TARGET.clone().sub(current);
 b.weaponMount.position.add(offset);b.weaponMountBase=b.weaponMount.position.clone();b.g.updateMatrixWorld(true);
}
function botProxyGripOffsets(id){
 if(id==='deagle')return{right:new T.Vector3(0,-.15,-.075),left:new T.Vector3(.055,-.055,.12)};
 if(id==='spas_12')return{right:new T.Vector3(0,-.07,-.05),left:new T.Vector3(0,-.015,.23)};
 if(id==='kar98')return{right:new T.Vector3(0,.045,.09),left:new T.Vector3(0,.045,.44)};
 return{right:new T.Vector3(0,-.14,-.075),left:new T.Vector3(0,.005,.225)};
}
function botAlignProxyWeapon(b,proxy){
 const grips=botProxyGripOffsets(b.weaponId);if(!b.proxyHandRight){b.proxyHandRight=new T.Group();b.proxyHandLeft=new T.Group();b.weaponMount.add(b.proxyHandRight,b.proxyHandLeft)}b.proxyHandRight.position.copy(grips.right);b.proxyHandLeft.position.copy(grips.left);
 b.weaponMount.position.copy(BOT_RIGHT_GRIP_TARGET).sub(grips.right);b.weaponMountBase=b.weaponMount.position.clone();
}
function botPoseWeaponArms(b){
 if(!b.g||!b.weaponMount)return;
 b.g.updateMatrixWorld(true);
 if(b.weaponRig&&b.weaponRightBone&&b.weaponLeftBone){
  const right=botWorldLocal(b.g,b.weaponRig.bones[b.weaponRightBone]),left=botWorldLocal(b.g,b.weaponRig.bones[b.weaponLeftBone]);
  botSetArmToward(b.g.p.ra,right);botSetArmToward(b.g.p.la,left);
 }else if(b.proxyHandRight&&b.proxyHandLeft){
  botSetArmToward(b.g.p.ra,botWorldLocal(b.g,b.proxyHandRight));botSetArmToward(b.g.p.la,botWorldLocal(b.g,b.proxyHandLeft));
 }
}
function botAudioVolume(b,max=.62){const d=Math.hypot(b.x-Pl.x,b.z-Pl.z);if(d>=62)return 0;return max*Math.pow(Math.max(0,1-d/62),1.45)}
function clearBotWeaponVisual(b){if(b.weaponMount){while(b.weaponMount.children.length)b.weaponMount.remove(b.weaponMount.children[0])}b.weaponRig=null;b.weaponContainer=null;b.weaponProxy=null;b.botFlash=null;b.proxyHandRight=b.proxyHandLeft=null;b.weaponRightBone=b.weaponLeftBone=null;b.weaponMountBase=null;if(b.g&&b.g.p){for(const n of ['ra','la'])if(b.g.p[n])b.g.p[n].scale.set(1,1,1)}}
function setBotWeaponDetail(b,detailed){
 if(detailed&&b.weaponRig)return;
 if(!detailed&&!b.weaponRig&&b.weaponProxy)return;
 clearBotWeaponVisual(b);
 if(b.weaponMount){b.weaponMount.position.set(0,1.34,.17);b.weaponMount.rotation.set(0,0,0)}
 if(detailed){
  const template=BOT_WEAPON_TEMPLATES.get(b.weaponId);if(!template){const proxy=makeBotProxyWeapon(b.weaponId);b.weaponMount.add(proxy.root);b.weaponProxy=proxy;b.botFlash=proxy.parts.flash;botAlignProxyWeapon(b,proxy);return}
  const rig=cloneBotWeaponRig(template),box3=new T.Box3().setFromObject(template.root),size=box3.getSize(new T.Vector3()),center=box3.getCenter(new T.Vector3()),long=Math.max(size.x,size.z,.01),desired=b.weaponId==='deagle'?.48:b.weaponId==='kar98'?1.02:.92,scale=desired/long;
  const holder=new T.Group();holder.rotation.y=Math.PI;rig.root.scale.setScalar(scale);rig.root.position.copy(center).multiplyScalar(-scale);holder.add(rig.root);b.weaponMount.add(holder);b.weaponRig=rig;b.weaponContainer=holder;
  // Os ossos lefthand/righthand são os dois punhos animados reais do modelo, não os sockets 1P sobrepostos.
  rig.onSnd=effect=>{if(/fire|shoot/i.test(String(effect)))return;const volume=botAudioVolume(b,.58);if(volume>0)TZ.play(AC,effect,volume,.96+Math.random()*.08)};
  const muzzle=rig.bones.muzzle_flash||rig.bones.muzzle_pos||rig.bones.barrel_end;
  if(muzzle){const flash=new T.Mesh(BOT_FLASH_DETAIL_GEOMETRY,botProxyMat('flash'));flash.position.set(0,0,0);flash.visible=false;muzzle.add(flash);b.botFlash=flash}
  botAlignDetailedWeapon(b);
  // Retoma o frame correto caso o NPC mude de LOD durante uma ação.
  syncBotWeaponAnimation(b);
 }else{
  const proxy=makeBotProxyWeapon(b.weaponId);b.weaponMount.add(proxy.root);b.weaponProxy=proxy;b.botFlash=proxy.parts.flash;botAlignProxyWeapon(b,proxy);
 }
}
function updateBotWeaponLOD(b,dt){b.weaponLodT=(b.weaponLodT||0)-dt;if(b.weaponLodT>0)return;b.weaponLodT=.65;const dist=Math.hypot(b.x-Pl.x,b.z-Pl.z),count=botDetailedWeaponCount(),busy=['reload','bolt','shoot','draw','inspect'].includes(b.action);if(!b.weaponRig&&dist<36&&count<BOT_WEAPON_DETAIL_LIMIT)setBotWeaponDetail(b,true);else if(b.weaponRig&&dist>49&&!busy)setBotWeaponDetail(b,false)}
function botRigPlay(b,name,loop=false){if(!b.weaponRig)return 0;const L=b.weaponRig.play(name,loop);return L||0}
function syncBotWeaponAnimation(b){
 const r=b.weaponRig;if(!r)return;let clip=null,loop=false,elapsed=0,L=0;
 if(b.action==='reload'){
  if(b.reloadPhase==='intro')clip=b.ammo<=0&&r.an.reload_intro_empty?'reload_intro_empty':'reload_intro';
  else if(b.reloadPhase==='loop'){clip='reload_loop';loop=true}
  else if(b.reloadPhase==='end')clip='reload_end';
  else clip=b.ammo<=0?'reload_empty':'reload_tactical';
  L=r.len(clip)||b.reloadStartDuration||.8;
  if(b.reloadPhase==='loop'){const ll=r.len(clip)||b.reloadLoopDuration||.62;elapsed=(b.reloadLoopT||0)%ll;L=ll}
  else elapsed=Math.max(0,L-(b.reloadTimer||0));
 }else if(b.action==='bolt'){clip='bolt';L=r.len(clip)||1;elapsed=Math.max(0,L-(b.actionTimer||0))}
 else if(b.action==='shoot'){clip='shoot';L=r.len(clip)||.16;elapsed=Math.max(0,L-(b.actionTimer||0))}
 else if(b.action==='draw'){clip='draw';L=r.len(clip)||.35;elapsed=Math.max(0,L-(b.actionTimer||0))}
 else if(b.action==='inspect'){clip=b.ammo<=0&&r.an.inspect_empty?'inspect_empty':'inspect';L=r.len(clip)||2;elapsed=Math.max(0,L-(b.actionTimer||0))}
 if(clip&&r.an[clip]){r.play(clip,loop);if(r.cur){r.cur.loop=loop;r.cur.t=Math.max(0,Math.min(Math.max(0,L-.001),elapsed));r.update(0);return}}
 r.cur=null;r.update(0);
}
function botReloadTransfer(b){const need=Math.max(0,b.st.mag-b.ammo),take=Math.min(need,b.reserve);b.ammo+=take;b.reserve-=take}
function botFinishReload(b){b.action='';b.reloadPhase='';b.reloadTimer=0;b.reloadLoopT=0;if(b.weaponRig){b.weaponRig.cur=null;b.weaponRig.update(0)}}
function botBeginReload(b){if(b.dead||b.action==='reload'||b.ammo>=b.st.mag||b.reserve<=0)return false;const an=(b.weaponRig&&b.weaponRig.an)||BOT_WEAPON_TEMPLATES.get(b.weaponId)?.an||{},shell=!!(an.reload_intro&&an.reload_loop&&an.reload_end);b.action='reload';b.reloadRetreatTimer=.58;b.reloadPhase=shell?'intro':'mag';b.reloadLoopT=0;
 if(shell){const intro=b.ammo<=0&&an.reload_intro_empty?'reload_intro_empty':'reload_intro';b.reloadTimer=(b.weaponRig?b.weaponRig.len(intro):0)||.8;b.reloadStartDuration=b.reloadTimer;botRigPlay(b,intro)}else{const anim=b.ammo<=0?'reload_empty':'reload_tactical';const def=(b.st.rl.cooldown||{})[b.ammo<=0?'empty':'tactical']||1.8;b.reloadTimer=(b.weaponRig?b.weaponRig.len(anim):0)||def;b.reloadStartDuration=b.reloadTimer;botRigPlay(b,anim)}return true}
function botBeginDraw(b){b.action='draw';const an=(b.weaponRig&&b.weaponRig.an)||BOT_WEAPON_TEMPLATES.get(b.weaponId)?.an||{},L=(b.weaponRig?b.weaponRig.len('draw'):0)||an.draw?.animation_length||.75;b.actionTimer=L;botRigPlay(b,'draw');const meta=TZ.idx[b.weaponId],volume=botAudioVolume(b,.34);if(meta?.snd?.draw&&volume>0)TZ.play(AC,meta.snd.draw,volume,.98+Math.random()*.04)}
function botBeginInspect(b){if(b.dead||b.action||b.inspectCooldown>0||!b.weaponRig)return false;const an=(b.weaponRig&&b.weaponRig.an)||BOT_WEAPON_TEMPLATES.get(b.weaponId)?.an||{},clip=b.ammo<=0&&an.inspect_empty?'inspect_empty':'inspect';b.action='inspect';b.actionTimer=(b.weaponRig?b.weaponRig.len(clip):0)||an[clip]?.animation_length||3;b.inspectCooldown=42+Math.random()*45;botRigPlay(b,clip);return true}
function botBeginBolt(b){b.pendingBolt=false;b.action='bolt';const an=(b.weaponRig&&b.weaponRig.an)||BOT_WEAPON_TEMPLATES.get(b.weaponId)?.an||{},len=(b.weaponRig?b.weaponRig.len('bolt'):0)|| (b.weaponId==='kar98'?1.05:.55);b.actionTimer=len;botRigPlay(b,'bolt');if(b.weaponRig&&b.weaponRig.cur)b.weaponRig.cur.loop=false}
function botUpdateWeaponAction(b,dt){
 if(b.weaponRig)b.weaponRig.update(dt);
 if(b.botFlashT>0){b.botFlashT=Math.max(0,b.botFlashT-dt);if(b.botFlash)b.botFlash.visible=b.botFlashT>0}
 if(b.action==='reload'){
  b.reloadTimer-=dt;
  if(b.reloadPhase==='mag'&&b.reloadTimer<=0){botReloadTransfer(b);botFinishReload(b)}
  else if(b.reloadPhase==='intro'&&b.reloadTimer<=0){b.reloadPhase='loop';b.reloadLoopT=0;const an=(b.weaponRig&&b.weaponRig.an)||BOT_WEAPON_TEMPLATES.get(b.weaponId)?.an||{};b.reloadLoopDuration=(b.weaponRig?b.weaponRig.len('reload_loop'):0)||.62;botRigPlay(b,'reload_loop',true)}
  else if(b.reloadPhase==='loop'){
   b.reloadLoopT+=dt;
   while(b.reloadLoopT>=b.reloadLoopDuration&&b.reloadPhase==='loop'){
    b.reloadLoopT-=b.reloadLoopDuration;if(b.ammo<b.st.mag&&b.reserve>0){b.ammo++;b.reserve--}
    if(b.ammo>=b.st.mag||b.reserve<=0){b.reloadPhase='end';const L=(b.weaponRig?b.weaponRig.len('reload_end'):0)||.8;b.reloadTimer=L;b.reloadStartDuration=L;botRigPlay(b,'reload_end')}
   }
  }else if(b.reloadPhase==='end'&&b.reloadTimer<=0)botFinishReload(b);
 }else if(b.action==='bolt'){
  b.actionTimer-=dt;if(b.actionTimer<=0){b.action='';if(b.weaponRig){b.weaponRig.cur=null;b.weaponRig.update(0)}}
 }else if(b.action==='shoot'){
  b.actionTimer-=dt;
  if(b.pendingBolt&&(b.weaponRig?(!b.weaponRig.cur||b.actionTimer<=0):b.actionTimer<=0))botBeginBolt(b);
  else if(!b.pendingBolt&&b.actionTimer<=0&&(!b.weaponRig||!b.weaponRig.cur))b.action='';
 }else if(b.action==='draw'||b.action==='inspect'){b.actionTimer-=dt;if(b.actionTimer<=0&&(!b.weaponRig||!b.weaponRig.cur)){b.action='';if(b.weaponRig){b.weaponRig.cur=null;b.weaponRig.update(0)}}}
}
function botShootVisual(b){b.action='shoot';b.actionTimer=(b.weaponRig?b.weaponRig.len('shoot'):0)||.16;b.pendingBolt=b.weaponId==='kar98'||b.weaponId==='spas_12';/* Reinicia o mesmo clipe em cada tiro, como o rig de primeira pessoa do jogador. */botRigPlay(b,'shoot');b.weaponKick=1;b.botFlashT=.075;if(b.botFlash)b.botFlash.visible=true;}
function BG(index=0){return TZ.idx[BOT_WEAPON_IDS[index%BOT_WEAPON_IDS.length]]}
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
function finishMatch(winner,fromNetwork=false){if(MATCH.ended)return;MATCH.ended=true;run=false;Pl.mortarOperatingId=null;$('#mortarPanel').hidden=true;updateMortarProximity();resetHeldInputs();if(NET.started&&NET.role==='host'&&!fromNetwork)netBroadcast({t:'roundEnd',winner,match:{time:MATCH.time,score:MATCH.score,caps:MATCH.caps,mode:cfg.mode}});NET.started=false;renderOnlineHud();$('#deathScreen').hidden=true;$('#deathActions').hidden=true;const title=winner==='EMPATE'?'EMPATE!':'LADO '+winner+' VENCEU!';$('#roundTitle').textContent=title;$('#roundStats').textContent=cfg.mode==='ctf'?`Capturas ${MATCH.caps.A} × ${MATCH.caps.B} · Abates ${MATCH.score.A} × ${MATCH.score.B}`:`Abates ${MATCH.score.A} × ${MATCH.score.B}`;$('#roundEnd').hidden=false;$('#bRematch').disabled=NET.enabled&&NET.role!=='host';$('#bRematch').textContent=NET.enabled&&NET.role!=='host'?'AGUARDANDO HOST':'NOVA PARTIDA';document.exitPointerLock&&document.exitPointerLock()}
function formatTime(t){t=Math.max(0,Math.ceil(t));return String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0')}
function closestEnemy(b,maxRange=52){const max2=maxRange*maxRange,near=[];for(const e of bots){if(e.dead||e.team===b.team)continue;const dx=e.x-b.x,dz=e.z-b.z,d2=dx*dx+dz*dz;if(d2>=max2)continue;let at=near.length;while(at>0&&near[at-1].d2>d2)at--;if(at<10){near.splice(at,0,{actor:e,d2});if(near.length>10)near.pop()}}if(!Pl.dead&&Pl.team!==b.team){const dx=Pl.x-b.x,dz=Pl.z-b.z,d2=dx*dx+dz*dz;if(d2<max2){let at=near.length;while(at>0&&near[at-1].d2>d2)at--;if(at<10){near.splice(at,0,{actor:Pl,d2});if(near.length>10)near.pop()}}}for(const c of near)if(los(b,c.actor))return{actor:c.actor,dist:Math.sqrt(c.d2)};return null}
function objectiveForBot(b){if(cfg.mode!=='ctf')return null;const own=flags[b.team],enemy=flags[otherTeam(b.team)];if(b.carriedFlag||(enemy.carrier&&enemy.carrier.team===b.team))return{x:own.homeX,z:own.homeZ,kind:'escort'};if(own.carrier&&own.carrier.team!==b.team)return{x:own.carrier.x,z:own.carrier.z,kind:'defend'};if(!own.atBase&&!own.carrier)return{x:own.x,z:own.z,kind:'return'};return{x:enemy.x,z:enemy.z,kind:'flag'}}
async function makeBots(){
 bots.forEach(b=>{if(b.carriedFlag)dropFlag(b);scene.remove(b.g)});bots.length=0;await prepareBotWeaponTemplates();
 const total=clampBots(cfg.bots);cfg.bots=total;
 for(let i=0;i<total;i++){
  const team=i%2===0?'A':'B',skinData=SKINS_DB[Math.random()*SKINS_DB.length|0],sk=await getSkin(skinData),g=total>40?makeBotChar(sk):makeChar(sk),gm=BG(Math.floor(i/2)),st=TZ.stats(gm.id,{});
  const weaponMount=new T.Group();weaponMount.position.set(0,1.34,.17);g.add(weaponMount);
  const marker=new T.Mesh(new T.BoxGeometry(.22,.12,.22),new T.MeshBasicMaterial({color:team==='A'?0x399cff:0xff5555}));marker.position.set(0,2.14,0);g.add(marker);scene.add(g);
  const b={g,gm,weaponId:gm.id,weaponMount,weaponRig:null,weaponContainer:null,weaponProxy:null,botFlash:null,botFlashT:0,weaponKick:0,st,team,marker,x:0,y:0,z:0,vy:0,hp:100,dead:false,rt:0,yaw:0,t:Math.random()*9,sd:Math.random()<.5?1:-1,alert:0,on:true,pt:0,wp:[],stun:0,kx:0,kz:0,sk:Math.random()*.72+.62,thinkT:Math.random()*.4,fireT:Math.random()*.8,grenadeT:25+Math.random()*18,grenades:1,target:null,lastX:0,lastZ:0,carriedFlag:null,role:Math.random()<.24?'support':Math.random()<.5?'flanker':'assault',action:'',actionTimer:0,pendingBolt:false,ammo:st.mag,reserve:st.mag*4,reloadPhase:'',reloadTimer:0,reloadRetreatTimer:0,inspectCooldown:0,weaponLodT:0};
  const proxy=makeBotProxyWeapon(gm.id);weaponMount.add(proxy.root);b.weaponProxy=proxy;respawnBot(b);bots.push(b);
 }
}
function respawnBot(b){
 if(b.carriedFlag)dropFlag(b);
 const p=spawnPos([Pl,...bots.filter(x=>x!==b&&!x.dead)],b.team==='B');b.x=p[0];b.z=p[1];b.y=hgt(b.x,b.z);b.vy=0;b.hp=100;b.dead=false;b.rt=0;b.g.position.set(b.x,b.y,b.z);b.g.rotation.set(0,0,0);b.g.visible=true;
 b.wp=[];b.pathGoalX=NaN;b.pathGoalZ=NaN;b.pathT=0;b.pt=0;b.alert=0;b.target=null;b.thinkT=.15+Math.random()*.35;b.fireT=.3+Math.random()*.8;b.grenades=1;b.grenadeT=28+Math.random()*18;b.stun=0;b.kx=b.kz=0;b.carriedFlag=null;
 b.mortarMission=null;if(b.weaponMount)b.weaponMount.visible=true;b.action='';b.actionTimer=0;b.pendingBolt=false;b.reloadPhase='';b.reloadTimer=0;b.reloadStartDuration=0;b.reloadRetreatTimer=0;b.inspectCooldown=20+Math.random()*24;
 b.ammo=b.st.mag;b.reserve=b.st.mag*4;b.weaponKick=0;b.botFlashT=0;
 if(b.weaponRig){b.weaponRig.cur=null;b.weaponRig.update(0)}
 if(b.weaponMount){b.weaponMount.rotation.set(0,0,0);if(b.weaponRig){b.weaponMount.position.set(0,1.34,.17);botAlignDetailedWeapon(b)}else if(b.weaponProxy){b.weaponMount.position.set(0,1.34,.17);botAlignProxyWeapon(b,b.weaponProxy)}}
 if(b.botFlash)b.botFlash.visible=false;
 if(b.weaponProxy){for(const m of Object.values(b.weaponProxy.parts||{}))if(m&&m.position&&m.name==='magazine')m.position.y=b.weaponId==='deagle'?-.135:-.14;if(b.weaponProxy.parts.flash)b.weaponProxy.parts.flash.visible=false}
 for(const n of ['ra','la','rl','ll','body','head'])if(b.g.p[n]){b.g.p[n].rotation.set(0,0,0);b.g.p[n].scale.set(1,1,1)}
 botBeginDraw(b);updateBotWeaponLOD(b,1);if(b.weaponRig)syncBotWeaponAnimation(b);botPoseWeaponArms(b);
}

const los=(a,b)=>{const ea=a.y+1.62,eb=b.y+(b.eyeCrouch?1.27:1.55),n=Math.hypot(b.x-a.x,b.z-a.z)/.5;for(let i=1;i<n;i++){const u=i/n;if(hgt(a.x+(b.x-a.x)*u,a.z+(b.z-a.z)*u)>ea+(eb-ea)*u)return false}return true};
function botShoot(b,target,dist){b.g.updateMatrixWorld(true);const e=new T.Vector3();if(b.botFlash)b.botFlash.getWorldPosition(e);else e.set(b.x,b.y+1.38,b.z).add(V(Math.sin(b.yaw),0,Math.cos(b.yaw)).multiplyScalar(.62));const t=V(target.x,target.y+(target===Pl?(target.eyeCrouch?1.27:1.62):1.25),target.z),d=t.sub(e).normalize(),er=(.032+dist*.00125)/b.sk;d.x+=(Math.random()-.5)*er;d.y+=(Math.random()-.5)*er;d.z+=(Math.random()-.5)*er;d.normalize();newBullet(e,d,b.st,1,{id:b.weaponId},.78,Math.min(b.st.speed,165),b.team);botShootVisual(b);const meta=TZ.idx[b.weaponId],volume=botAudioVolume(b,.66),played=meta&&meta.snd?TZ.play(AC,meta.snd.shoot,volume,.97+Math.random()*.06):0;if(!played&&volume>.015)snd(.12,Math.max(.02,volume*.62),1200)}
function botMoveToward(b,x,z,dt,speed=3.15){const dx=x-b.x,dz=z-b.z;if(Math.hypot(dx,dz)<.55)return 0;const ty=Math.atan2(dx,dz);let d=ty-b.yaw;d=Math.atan2(Math.sin(d),Math.cos(d));b.yaw+=d*Math.min(1,dt*6.5);moveE(b,Math.sin(b.yaw)*speed*dt,Math.cos(b.yaw)*speed*dt,.30);return 1}
function updateBot(b,dt){
 if(b.dead){b.rt-=dt;b.g.position.set(b.x,b.y+.3,b.z);b.g.rotation.x=-1.5;if(b.weaponRig)b.weaponRig.update(dt);if(b.rt<=0)respawnBot(b);return}
 updateBotWeaponLOD(b,dt);botUpdateWeaponAction(b,dt);b.stun-=dt;b.fireT-=dt;b.grenadeT-=dt;b.thinkT-=dt;b.inspectCooldown=Math.max(0,(b.inspectCooldown||0)-dt);if(b.action==='reload')b.reloadRetreatTimer=Math.max(0,(b.reloadRetreatTimer||0)-dt);let mvs=0;
 const near=b.thinkT<=0;if(near){b.thinkT=.30+Math.min(.72,bots.length*.0035)+Math.random()*.18;const found=closestEnemy(b);if(found){b.target=found.actor;b.lastX=found.actor.x;b.lastZ=found.actor.z;b.alert=4.2}else if(b.alert>0){b.alert-=.3}else b.target=null}
 if(b.kx||b.kz){moveE(b,b.kx,b.kz,.30);b.kx*=.75;b.kz*=.75}
 if(b.mortarMission&&updateBotMortarMission(b,dt))return;
 const target=b.target&&!b.target.dead&&b.target.team!==b.team?b.target:null,dist=target?Math.hypot(target.x-b.x,target.z-b.z):Infinity,visible=!!(target&&dist<54&&los(b,target));
 if(b.ammo<=0&&b.reserve>0&&b.action!=='reload')botBeginReload(b);
 else if(b.reserve>0&&b.action!=='reload'&&b.ammo<=Math.max(1,Math.ceil(b.st.mag*.22))&&(!visible||dist>24)&&Math.random()<dt*.22)botBeginReload(b);
 if(visible&&b.stun<=0){
  b.alert=4.2;b.lastX=target.x;b.lastZ=target.z;const ty=Math.atan2(target.x-b.x,target.z-b.z);let d=ty-b.yaw;d=Math.atan2(Math.sin(d),Math.cos(d));b.yaw+=d*Math.min(1,dt*(4.6+b.sk*2.5));
  const flank=b.role==='flanker'?Math.sin(b.t*1.2+b.sd)*.42+b.sd*.72:b.role==='support'?Math.sin(b.t*.8+b.sd)*.18+b.sd*.18:Math.sin(b.t*1.2+b.sd)*.28+b.sd*.4,fw=b.hp<30?-.85:b.role==='support'?(dist>17?.65:dist<9?-.5:.02):(dist>15?1:dist<6?-.38:.05),pace=(b.hp<30?2.6:b.role==='flanker'?3.35:3.05)*dt;
  if(b.action==='reload'){if(b.reloadRetreatTimer>0){moveE(b,-Math.sin(b.yaw)*1.75*dt,-Math.cos(b.yaw)*1.75*dt,.30);mvs=1}}
  else if(b.action!=='inspect'){moveE(b,(Math.sin(b.yaw)*fw+Math.cos(b.yaw)*flank)*pace,(Math.cos(b.yaw)*fw-Math.sin(b.yaw)*flank)*pace,.30);mvs=1}
  const aimErr=Math.abs(d),canFire=b.action!=='reload'&&b.action!=='bolt'&&b.action!=='inspect'&&b.action!=='draw'&&!b.pendingBolt;
  if(canFire&&b.ammo>0&&aimErr<.23&&dist<48&&b.fireT<=0){botShoot(b,target,dist);b.ammo--;const cadence=60/Math.max(120,b.st.rpm||450),weaponDelay=b.weaponId==='kar98'?1.38:b.weaponId==='spas_12'?.78:b.st.type==='shotgun'?.44:cadence*(b.st.type==='pistol'?2.2:1.55);b.fireT=Math.max(weaponDelay,(1-b.sk)*.18)}
  // Granadas continuam raras; o novo sistema visual não aumenta a frequência.
  if(!['reload','inspect','bolt','draw'].includes(b.action)&&b.grenades>0&&b.grenadeT<=0&&dist>9&&dist<19&&Math.random()<dt*.075){const nearby=bots.filter(x=>!x.dead&&x.team!==b.team&&Math.hypot(x.x-target.x,x.z-target.z)<4).length;if(nearby>=1){const allies=bots.some(x=>!x.dead&&x.team===b.team&&x!==b&&Math.hypot(x.x-target.x,x.z-target.z)<5);if(!allies){b.grenades--;b.grenadeT=999;const dd=V(target.x-b.x,0,target.z-b.z).normalize();dd.y=.42;throwGrenade(b.team,V(b.x,b.y+1.6,b.z),dd,Math.min(15,7+dist*.38))}}}
 }else if(b.stun<=0){
  if(b.action==='reload'){if(b.reloadRetreatTimer>0){moveE(b,-Math.sin(b.yaw)*1.75*dt,-Math.cos(b.yaw)*1.75*dt,.30);mvs=1}}
  else if(b.action!=='inspect'){
   const objective=objectiveForBot(b);let tx,tz;if(b.alert>0&&Number.isFinite(b.lastX)&&Number.isFinite(b.lastZ)){tx=b.lastX;tz=b.lastZ;b.alert=Math.max(0,b.alert-dt*.8)}else if(objective){tx=objective.x;tz=objective.z}else{b.pt-=dt;const atPatrolGoal=Number.isFinite(b.pathGoalX)&&Math.hypot(b.x-b.pathGoalX,b.z-b.pathGoalZ)<1.1;if(!Number.isFinite(b.pathGoalX)||b.pt<=0||atPatrolGoal){const p=TR[Math.random()*TR.length|0];b.pathGoalX=p[0];b.pathGoalZ=p[1];b.wp=path(b.x,b.z,p[0],p[1]);b.pt=3.2+Math.random()*2.4;b.pathT=.7}tx=b.pathGoalX;tz=b.pathGoalZ}
   if(Number.isFinite(tx)&&Number.isFinite(tz)){b.pathT=(b.pathT||0)-dt;const changed=!Number.isFinite(b.pathGoalX)||Math.hypot(b.pathGoalX-tx,b.pathGoalZ-tz)>2.4,farWithoutPath=!b.wp.length&&Math.hypot(b.x-tx,b.z-tz)>1.2;if(changed||(farWithoutPath&&b.pathT<=0)){b.wp=path(b.x,b.z,tx,tz);b.pathGoalX=tx;b.pathGoalZ=tz;b.pathT=.7}const wp=b.wp[0]||[tx,tz];if(Math.hypot(wp[0]-b.x,wp[1]-b.z)<.75)b.wp.shift();else mvs=botMoveToward(b,wp[0],wp[1],dt,b.hp<30?2.7:3.2)}
  }
 }
 if(!visible&&b.action===''&&b.stun<=0&&b.inspectCooldown<=0&&mvs===0&&Math.random()<dt*.16)botBeginInspect(b);
 grav(b,dt);tryFlagInteract(b);b.t+=dt*(mvs?8.5:1.6);const phase=b.t,sw=Math.sin(phase)*.82*mvs,bob=(.012+Math.abs(Math.cos(phase*2))*.025)*mvs+Math.sin(bt*1.7+b.t)*.008*(1-mvs);b.g.position.set(b.x,b.y,b.z);b.g.rotation.y=b.yaw;b.g.p.rl.rotation.x=sw;b.g.p.ll.rotation.x=-sw;b.g.p.body.position.y=12*PX+bob;b.g.p.body.rotation.x=mvs?.045:Math.sin(bt*1.5+b.t)*.012;b.g.p.head.rotation.x=-b.g.p.body.rotation.x*.35+Math.sin(phase)*.025*mvs;
 const progress=b.action==='reload'?(b.reloadPhase==='loop'?Math.min(1,b.reloadLoopT/Math.max(.1,b.reloadLoopDuration||.65)):Math.max(0,1-b.reloadTimer/Math.max(.1,b.reloadStartDuration||1))):0,shootKick=b.weaponKick||0;b.weaponKick=Math.max(0,shootKick-dt*8);
 if(b.weaponMount){const base=b.weaponMountBase||new T.Vector3(0,1.34,.17);b.weaponMount.position.set(base.x,base.y+bob*.55,base.z);b.weaponMount.rotation.x=-.025+shootKick*.105+(mvs&&b.fireT>0.2&&!visible?.09:0);b.weaponMount.rotation.z=Math.sin(phase)*.018*mvs;if(b.weaponProxy){const q=b.weaponProxy.parts,anim=progress;if(q.mag)q.mag.position.y=(b.action==='reload'?-.14+Math.sin(anim*Math.PI)*.08:-.14);if(q.slide)q.slide.position.z=.035+(b.action==='shoot'?shootKick*.025:0);if(q.pump)q.pump.position.z=.23+(b.action==='bolt'?Math.sin((b.actionTimer||0)*7)*.07:0);if(q.bolt)q.bolt.rotation.x=b.action==='bolt'?Math.sin((b.actionTimer||0)*7)*.45:b.action==='reload'?Math.sin(anim*Math.PI)*.2:0;}}
 // Os dois braços do soldado terminam exatamente nos punhos animados da arma; tiro, inspeção e recarga ficam sincronizados.
 botPoseWeaponArms(b);
}
/* ========== LOOP ========== */
function resetHeldInputs(){if(typeof controlReleases!=='undefined')for(const release of controlReleases.values())release(null);firing=false;Pl.burst=0;sprintBtn=false;sprint=false;crouch=false;aimOn=false;Pl.leanSel=0;for(const k of Object.keys(keys))keys[k]=0;mv.x=mv.y=0;}
function clearRoundEffects(){for(const b of bul){scene.remove(b.m);b.m.geometry.dispose();b.m.material.dispose()}bul.length=0;for(const g of gren)scene.remove(g.m);gren.length=0;for(const m of pool)m.visible=false;for(const d of decals)scene.remove(d);decals.length=0;for(const e of officialBlastFX)cleanupOfficialBlast(e);officialBlastFX.length=0;for(const e of officialMuzzleFX){scene.remove(e.part.sprite);e.part.mat.dispose();e.atlas.texture.dispose()}officialMuzzleFX.length=0;for(const s of [...scorchPatches])removeScorchPatch(s);flashT=0;fl.visible=fl2.visible=false;lt.intensity=0;}
function respawnPlayer(){if(!Pl.dead||MATCH.ended)return;if(NET.started&&NET.role==='client'){if(NET.pendingRespawn)return;NET.pendingRespawn=true;$('#bDeathRespawn').disabled=true;$('#bDeathRespawn').textContent='SOLICITANDO...';netSendHost({t:'respawnRequest'});return}
 resetHeldInputs();menu.hidden=true;ui.hidden=false;run=true;const avoid=[...bots.filter(b=>!b.dead),...([...NET.remotePlayers.values()].filter(r=>!r.dead))],p=spawnPos(avoid,Pl.team==='B');Object.assign(Pl,{x:p[0],z:p[1],y:hgt(p[0],p[1]),vy:0,hp:100,ar:50,gr:2,st:100,dead:false,rt:0,on:true,carriedFlag:null,yaw:0,pitch:0,rec:0,shake:0,eye:1.62,eyeCrouch:false,leanV:0,leanSh:0,act:null,fcd:0,dryT:0,burst:0});
 WS.forEach(w=>{if(w){w.a=w.st.mag;w.r=w.st.mag*4;w.mode=0;w.zi=0;w.sp=0}});resetWeaponPose();setW(0,1,true);if(cam){cam.position.set(Pl.x,Pl.y+Pl.eye,Pl.z);cam.rotation.set(0,0,0);cam.fov=75;cam.updateProjectionMatrix()}camBob=0;punch=bloom=sup=0;$('#deathScreen').hidden=true;$('#deathActions').hidden=true;$('#bDeathRespawn').disabled=false;$('#bDeathRespawn').textContent='VOLTAR AO COMBATE';if(NET.started&&NET.role==='host')netBroadcast({t:'respawn',id:NET.localId,state:{x:Pl.x,y:Pl.y,z:Pl.z}});feed('Você voltou ao combate · Lado '+Pl.team);}
function resetMatch(silentWeapons=false){matchEpoch++;MATCH.score.A=MATCH.score.B=0;MATCH.caps.A=MATCH.caps.B=0;MATCH.time=300;MATCH.ended=false;BOT_MORTAR_AI.nextAt.A=120;BOT_MORTAR_AI.nextAt.B=120;BOT_MORTAR_AI.lastOperator={A:null,B:null};Pl.team=NET.enabled?NET.team:'A';clearMortarSystems();if(!NET.started||NET.role==='host')setupSpawnMortars();Pl.mortarKit=1;Pl.mortarOperatingId=null;Pl.k=Pl.d=0;Pl.hp=100;Pl.ar=50;Pl.gr=2;Pl.st=100;Pl.dead=false;Pl.rt=0;Pl.vy=0;Pl.on=true;Pl.carriedFlag=null;Pl.yaw=0;Pl.pitch=0;Pl.rec=0;Pl.shake=0;Pl.eye=1.62;Pl.eyeCrouch=false;Pl.leanV=Pl.leanSh=0;Pl.act=null;Pl.fcd=0;Pl.dryT=0;resetHeldInputs();clearRoundEffects();punch=bloom=sup=camBob=0;const p=spawnPos([...bots,...NET.remotePlayers.values()].filter(a=>!a.dead),Pl.team==='B');Pl.x=p[0];Pl.z=p[1];Pl.y=hgt(Pl.x,Pl.z);WS.forEach(w=>{if(w){w.a=w.st.mag;w.r=w.st.mag*4;w.mode=0;w.zi=0}});if(!NET.started)bots.forEach(respawnBot);resetFlags();resetWeaponPose();setW(0,1,silentWeapons);if(cam){cam.fov=75;cam.updateProjectionMatrix();placeCameraAtPlayer()}$('#deathScreen').hidden=true;$('#deathActions').hidden=true;$('#roundEnd').hidden=true;feed(cfg.mode==='ctf'?'Lado '+Pl.team+': capture a bandeira inimiga e retorne à sua base.':'Você está no Lado '+Pl.team+'. Elimine o time adversário.')}
function placeCameraAtPlayer(){if(!cam)return;cam.position.set(Pl.x,Pl.y+Pl.eye,Pl.z);cam.rotation.set(Pl.pitch||0,Pl.yaw||0,0);cam.updateMatrixWorld(true)}
async function beginMatch(){
 // Nunca deixe a câmera/renderer presos no canvas da pré-visualização do loadout.
 if(previewActive)leavePreview();
 cfg.bots=clampBots(cfg.bots);
 if(bots.length!==cfg.bots)await makeBots();
 const silentWeapons=silentNextStart;silentNextStart=false;
 resetHeldInputs();resetMatch(silentWeapons);
 if(!G())throw new Error('A arma principal não foi carregada. Abra o LOADOUT e tente novamente.');
 menu.hidden=true;ui.hidden=false;placeScreenToggle('game');syncScreenBtn();
 placeCameraAtPlayer();
 run=true;clock.getDelta();
}
function updateWeather(dt){if(!weatherLines||!weatherOffsets||!weatherY)return;const a=weatherLines.geometry.attributes.position.array;for(let i=0;i<weatherY.length;i++){weatherY[i]-=dt*8.5;if(weatherY[i]<.8)weatherY[i]=9+Math.random()*7;const k=i*6,x=Pl.x+weatherOffsets[i*2],z=Pl.z+weatherOffsets[i*2+1],y=Pl.y+weatherY[i];a[k]=x;a[k+1]=y;a[k+2]=z;a[k+3]=x+.035;a[k+4]=y+.16;a[k+5]=z+.035}weatherLines.geometry.attributes.position.needsUpdate=true}
function update(dt){Pl.fcd-=dt;Pl.dryT=(Pl.dryT||0)-dt;bt+=dt;const w=G();if(!Pl.mortarOperatingId&&firing&&w&&w.st.modes[w.mode%w.st.modes.length]==='auto')fire();if(!Pl.mortarOperatingId&&firing&&w&&w.st.modes[w.mode%w.st.modes.length]==='burst'&&Pl.burst>0)fire();if(Pl.act&&Pl.act.n==='rm'&&firing)Pl.act.stop=1;
 Pl.eyeCrouch=crouch&&!sprint;const te=Pl.eyeCrouch?1.27:1.62;Pl.eye+=(te-Pl.eye)*Math.min(1,dt*10);
 if(Pl.dead){Pl.rt=Math.max(0,Pl.rt-dt);camBob+=(0-camBob)*Math.min(1,dt*8);cam.position.y=Math.max(Pl.y+.3,cam.position.y-dt*2);if(Pl.rt<=0&&!MATCH.ended)$('#deathActions').hidden=false}
 else{let mx=Pl.mortarOperatingId?0:mv.x+(keys.d?1:0)-(keys.a?1:0),my=Pl.mortarOperatingId?0:mv.y+(keys.w?1:0)-(keys.s?1:0);const l=Math.hypot(mx,my);if(l>1){mx/=l;my/=l}mvAmt=Math.min(1,l);const want=(keys.sh||sprintBtn)&&my>.3&&Pl.st>5&&!aimOn&&!Pl.eyeCrouch&&!(Pl.act&&Pl.act.n==='rl');if(sprintBtn&&(sprint&&!want||aimOn||crouch||Pl.st<=5||(Pl.act&&Pl.act.n==='rl')))sprintBtn=false;sprint=!!want;$('#bX').classList.toggle('on',sprintBtn);Pl.st=Math.max(0,Math.min(100,Pl.st+(sprint?-22:14)*dt));
  const ws=w?w.st:{w:3,mv:{}},mvm=1+(ws.mv.base||0)+(aimOn?ws.mv.aim||-.2:0)+(Pl.act&&Pl.act.n==='rl'?ws.mv.reload||-.15:0)-Math.min(.4,ws.w*.015),spd=(sprint?7.4:Pl.eyeCrouch?2.6:aimOn?2.8:5)*mvm*(1-sup*.2)*(Pl.dryS||1)*dt,sy=Math.sin(Pl.yaw),cy=Math.cos(Pl.yaw);moveE(Pl,(-sy*my+cy*mx)*spd,(-cy*my-sy*mx)*spd,.30);if(keys.sp&&Pl.on)Pl.vy=6.5;grav(Pl,dt);if(!NET.started||NET.role==='host'){tryFlagInteract(Pl);if(NET.started)for(const rp of NET.remotePlayers.values())if(!rp.dead)tryFlagInteract(rp)}
  walkT+=dt*(sprint?12:8)*mvAmt;const bobTarget=mvAmt*(sprint?.058:.026);camBob+=(bobTarget-camBob)*Math.min(1,dt*8);const r=Math.min(Pl.rec,dt*3);Pl.pitch-=r;Pl.rec-=r;Pl.pitch=Math.max(-1.5,Math.min(1.5,Pl.pitch));Pl.shake=Math.max(0,Pl.shake-dt*.25);const sh=Pl.shake*(Math.random()-.5);if(sprint)Pl.leanSel=0;const ln=sprint?0:Math.max(-1,Math.min(1,(keys.le?1:0)-(keys.lq?1:0)+(Pl.leanSel||0)));$('#bQ').classList.toggle('on',Pl.leanSel==-1);$('#bE').classList.toggle('on',Pl.leanSel==1);Pl.leanV=(Pl.leanV||0)+(ln-(Pl.leanV||0))*Math.min(1,dt*9);const rx_=Math.cos(Pl.yaw),rz_=-Math.sin(Pl.yaw),ey=Pl.y+Pl.eye,sg=Math.sign(Pl.leanV);let lo=Math.abs(Pl.leanV)*.42;if(sg){while(lo>0&&(solidVoxel(Math.floor(Pl.x+rx_*sg*(lo+.18)),Math.floor(Pl.z+rz_*sg*(lo+.18)),Math.floor(ey))||solidVoxel(Math.floor(Pl.x+rx_*sg*(lo+.18)),Math.floor(Pl.z+rz_*sg*(lo+.18)),Math.floor(ey-.8))))lo-=.04;lo=Math.max(0,lo)}const lf=Math.abs(Pl.leanV)>.001?lo/(Math.abs(Pl.leanV)*.42):0;Pl.leanSh=lo*sg;cam.position.set(Pl.x+rx_*Pl.leanSh,ey+Math.sin(walkT*2)*camBob*(sprint?1:.58)-Math.abs(Pl.leanSh)*.08,Pl.z+rz_*Pl.leanSh);cam.rotation.set(Pl.pitch+sh,Pl.yaw+sh*.7,sh*2+Math.sin(walkT)*camBob*.11-Pl.leanV*lf*.2)}
 updateWeather(dt);sup=Math.max(0,sup-dt*.4);bloom=Math.max(0,bloom-dt*.05);punch=Math.max(0,punch-dt*7);crates.forEach(c=>{c.rotation.y+=dt;if(c.userData.t>0){c.userData.t-=dt;c.visible=c.userData.t<=0}else if(!NET.started&&!Pl.dead&&Math.hypot(c.position.x-Pl.x,c.position.z-Pl.z)<1.3){Pl.hp=Math.min(100,Pl.hp+35);Pl.ar=100;Pl.gr=Math.min(4,Pl.gr+2);WS.forEach(q=>q&&(q.r=q.st.mag*5));c.userData.t=25;c.visible=false;feed('Suprimentos coletados: vida, colete, munição e granadas');tone(660,.12,.12,'sine')}});if(lt.intensity>0){lt.userData.t-=dt;lt.intensity=Math.max(0,lt.userData.t*20)}
 if(w){const r=w.rig,a=Pl.act,s=w.st;aimT+=((aimOn&&!sprint&&!(a&&a.n!=='bolt'&&a.n!=='draw'))?1:-1)*dt/Math.max(.1,s.aim);aimT=Math.max(0,Math.min(1,aimT));const ai=aimInfo(w),z=1+(ai.z-1)*aimT,fov=2*Math.atan(Math.tan(37.5*D2R)/z)/D2R+punch*1.5;cam.fov+=(fov-cam.fov)*Math.min(1,dt*14);cam.updateProjectionMatrix();const grenadeAct=!!(a&&a.n==='grenade'),full=ai.full&&aimT>.92&&!grenadeAct,scopeEl=$('#scope');scopeEl.hidden=!full||!!Pl.mortarOperatingId;scopeEl.dataset.sight=full?(w.sel.scope||'default'):'default';scopeEl.classList.remove('model-reticle');holder.visible=!full&&!Pl.mortarOperatingId;$('#dot').hidden=!(aimT>.8&&ai.dot&&!full&&!Pl.mortarOperatingId);$('#cross').style.opacity=aimT>.3?0:1;r.root.visible=!Pl.dead&&!grenadeAct&&!Pl.mortarOperatingId;if(grenadeView)grenadeView.root.visible=grenadeAct;const off=r.idle.clone().multiplyScalar(-1).lerp(r.iron.clone().multiplyScalar(-1),aimT);r.root.position.copy(off);bobT+=dt*(sprint?10:7)*mvAmt;let px=Math.sin(bobT)*.006*mvAmt*(1-aimT*.8),py=Math.abs(Math.cos(bobT))*.008*mvAmt*(1-aimT*.8),pz=0,rx=0,ry=0,rz=0;const spT=sprint?1:0;w.sp=(w.sp||0)+(spT-(w.sp||0))*Math.min(1,dt*9);rx-=w.sp*.6;ry+=w.sp*.2;py-=w.sp*.55;px+=w.sp*.05;if(a){const p=a.d?Math.min(a.t/a.d,1):1;if(a.fb){const sn=Math.sin(Math.PI*p);if(a.n==='draw'){py-=.45*(1-p);rx-=1*(1-p)}else if(a.n==='rl'){rx+=.5*sn;rz+=.4*sn;py-=.12*sn}else if(a.n==='insp'){ry+=sn*1.3;rz+=Math.sin(6.28*p)*.4}}}r.update(dt);holder.position.set(px,py,pz+punch*.012);holder.rotation.set(rx+punch*.012,ry,rz);actUpdate(dt);flashT-=dt;const fo=flashT>0&&holder.visible&&!full&&!s.silenced;fl.visible=fl2.visible=fo;if(fo&&r.flash){const m=r.root.localToWorld(r.flash.clone());fl.position.copy(m);fl.quaternion.copy(cam.quaternion);fl.rotateZ(Math.random()*6);fl2.position.copy(m);if(Math.random()<.6)smoke(m,1,.8,0x999999)}const ls=r.atts&&r.atts.laser;if(ls){if(!w.lz){w.lz=new T.Mesh(new T.SphereGeometry(.04,6,6),new T.MeshBasicMaterial({color:0xff2222,depthTest:false}));scene.add(w.lz)}const d=V(0,0,-1).applyQuaternion(cam.quaternion),o=cam.position;w.lz.position.copy(o).addScaledVector(d,rayWorld(o,d,60)-.05);w.lz.visible=holder.visible&&!full&&cur===WS.indexOf(w)}else if(w.lz)w.lz.visible=false;$('#am').innerHTML=s.name+' ['+s.modes[w.mode%s.modes.length].toUpperCase()+']<br>'+w.a+' / '+w.r+'<br><span style="font-size:13px">🛡'+Math.ceil(Pl.ar)+' 💣'+Pl.gr+(ai.z>1.3?' 🔍'+ai.z.toFixed(1)+'x':'')+'</span>'}
 if(!NET.started)for(const b of bots)updateBot(b,dt);updateRemoteActors(dt);updateFlags();for(let i=bul.length-1;i>=0;i--)stepBullet(bul[i],dt,i);updGren(dt);updateMortarSystemsSafe(dt);updateOfficialExplosionFX(dt);updateScorchPatches();for(const m of pool){if(!m.visible)continue;m.v.y-=m.gr*dt;m.position.addScaledVector(m.v,dt);const g=hgt(m.position.x,m.position.z);if(m.position.y<g+m.s/2){m.position.y=g+m.s/2;m.v.y*=-m.b;m.v.x*=.6;m.v.z*=.6}m.life-=dt;m.scale.setScalar(m.s*Math.min(1,m.life/.3));if(m.life<=0)m.visible=false}
 if(!NET.started||NET.role==='host'){MATCH.time=Math.max(0,MATCH.time-dt);checkMatchEnd()}if(NET.started)sendNetworkTick(dt);const mode=cfg.mode==='ctf'?'BANDEIRA':'MATANÇA',score=cfg.mode==='ctf'?`${MATCH.caps.A} × ${MATCH.caps.B} CAP`:`${MATCH.score.A} × ${MATCH.score.B}`;$('#hp').textContent='❤ '+Math.ceil(Pl.hp)+' · LADO '+Pl.team;$('#sc').textContent=`A ${score} B · ${formatTime(MATCH.time)} · ${mode}`;}
let lastFrameErrorAt=0;
function loop(){
 requestAnimationFrame(loop);
 try{
  const dt=Math.min(clock.getDelta(),.05);
  if(previewActive&&previewScene&&!run){if(previewRig)previewRig.update(dt);if(previewWrap){previewT+=dt;previewWrap.rotation.set(previewPitch,previewYaw+(previewDrag?0:Math.sin(previewT*.7)*.22),.02)}ren.render(previewScene,previewCam);return}
  if(run){if(G())update(dt);else{console.error('Voxel Strike: partida ativa sem arma principal (WS[0]).');if(Date.now()-lastFrameErrorAt>2500){lastFrameErrorAt=Date.now();feed('Arma não carregada — volte ao menu e tente novamente.')}}}
  if(ren&&scene&&cam)ren.render(scene,cam);
 }catch(err){
  console.error('Erro no loop do Voxel Strike:',err);
  if(Date.now()-lastFrameErrorAt>2500){lastFrameErrorAt=Date.now();const f=$('#feed');if(f)f.textContent='Erro interno da partida: '+(err&&err.message||err)}
  try{if(ren&&scene&&cam)ren.render(scene,cam)}catch(renderErr){console.error('Erro ao renderizar a cena:',renderErr)}
 }
}
/* ========== FIRESTORE: DIRETÓRIO PÚBLICO DE SALAS ========== */
const VOXEL_ROOMS_COLLECTION='voxelStrikeRooms';
const FIREBASE_WEB_SDK_VERSION='13.4.0';
async function ensureVoxelFirestore(){
 if(NET.fsDb&&NET.fsApi)return NET.fsApi;
 if(NET.fsPromise)return NET.fsPromise;
 NET.fsPromise=(async()=>{
  const cfg=window.VOXEL_FIREBASE_CONFIG;
  const required=['apiKey','projectId','appId'];
  const missing=required.filter(k=>!cfg||!cfg[k]||String(cfg[k]).startsWith('COLE_')||String(cfg[k]).startsWith('SEU_'));
  if(missing.length)throw new Error('Falta configurar Firebase. Abra firebase-config.js e cole apiKey, projectId e appId do seu app Web.');
  const base='https://www.gstatic.com/firebasejs/'+FIREBASE_WEB_SDK_VERSION+'/';
  const [appSdk,fs]=await Promise.all([import(base+'firebase-app.js'),import(base+'firebase-firestore.js')]);
  const appName='voxel-strike-firestore';
  NET.fsApp=appSdk.getApps().find(a=>a.name===appName)||appSdk.initializeApp(cfg,appName);
  NET.fsDb=fs.getFirestore(NET.fsApp);NET.fsApi=fs;
  return fs;
 })().catch(err=>{NET.fsPromise=null;throw err});
 return NET.fsPromise;
}
function activeRoomQuery(){const fs=NET.fsApi;return fs.query(fs.collection(NET.fsDb,VOXEL_ROOMS_COLLECTION),fs.where('status','in',['waiting','playing']))}
function renderNetServers(rows){
 const list=$('#netServerList');if(!list)return;list.replaceChildren();
 if(!rows.length){const empty=document.createElement('div');empty.className='net-empty';empty.textContent='Nenhum servidor ativo agora. Crie uma sala para aparecer aqui.';list.append(empty);return}
 for(const room of rows){
  const card=document.createElement('div');card.className='net-server-card'+(room.status==='playing'?' playing':'');
  const meta=document.createElement('div');meta.className='net-server-meta';
  const title=document.createElement('div');title.className='net-server-title';title.textContent=(room.hostName||'HOST')+' · '+(room.roomCode||'SALA');
  const details=document.createElement('div');details.className='net-server-details';details.textContent=(room.maxPlayers===4?'2v2':'1v1')+' · '+Math.min(room.playerCount||1,room.maxPlayers||2)+'/'+(room.maxPlayers||2)+' jogadores · '+(room.gameMode==='ctf'?'Captura da bandeira':'Matança');
  const state=document.createElement('div');state.className='net-server-state';state.textContent=room.status==='playing'?'EM PARTIDA':'AGUARDANDO JOGADORES';
  meta.append(title,details,state);
  const join=document.createElement('button');join.type='button';join.className='net-join-room';join.textContent='ENTRAR';
  const full=(Number(room.playerCount)||1)>=(Number(room.maxPlayers)||2);
  join.disabled=room.status!=='waiting'||full||NET.enabled;
  if(room.status==='playing')join.textContent='EM JOGO';else if(full)join.textContent='CHEIA';
  join.addEventListener('click',()=>joinOnlineRoom(room.roomCode).catch(e=>{console.error(e);netStatus('Não foi possível entrar: '+e.message,'net-wait')}));
  card.append(meta,join);list.append(card);
 }
}
async function startNetDirectory(force=false){
 const list=$('#netServerList');if(!list)return;
 try{
  await ensureVoxelFirestore();
  if(force&&NET.roomsUnsub){NET.roomsUnsub();NET.roomsUnsub=null}
  if(NET.roomsUnsub)return;
  if(list.childElementCount===0){const loading=document.createElement('div');loading.className='net-empty';loading.textContent='Buscando servidores ativos...';list.append(loading)}
  NET.roomsUnsub=NET.fsApi.onSnapshot(activeRoomQuery(),snapshot=>{
   const now=Date.now(),rows=[];
   snapshot.forEach(docSnap=>{const d=docSnap.data()||{};let age=0;try{age=d.lastSeen&&typeof d.lastSeen.toMillis==='function'?now-d.lastSeen.toMillis():0}catch(_){}
    if(age>70000)return;
    rows.push({id:docSnap.id,roomCode:String(d.roomCode||docSnap.id),peerId:String(d.peerId||''),hostName:String(d.hostName||'HOST').slice(0,16),maxPlayers:Number(d.maxPlayers)||2,playerCount:Number(d.playerCount)||1,status:d.status==='playing'?'playing':'waiting',gameMode:d.gameMode==='ctf'?'ctf':'slaughter',createdAt:d.createdAt&&d.createdAt.toMillis?d.createdAt.toMillis():0,lastSeenAt:d.lastSeen&&d.lastSeen.toMillis?d.lastSeen.toMillis():0});
   });
   rows.sort((a,b)=>b.createdAt-a.createdAt);NET.roomsData=rows;renderNetServers(rows);
   if(!NET.enabled)netStatus(rows.length+' servidor(es) ativo(s) encontrado(s) no Firestore.','net-online');
  },error=>{console.error('Firestore salas:',error);netStatus('Erro ao ler as salas do Firestore: '+(error.code||error.message),'net-wait');renderNetServers([])});
  if(NET.roomsPruneTimer)clearInterval(NET.roomsPruneTimer);NET.roomsPruneTimer=setInterval(()=>{const now=Date.now();renderNetServers((NET.roomsData||[]).filter(r=>!r.lastSeenAt||now-r.lastSeenAt<70000))},15000);
 }catch(e){console.error(e);renderNetServers([]);netStatus(e.message,'net-wait')}
}
async function refreshNetDirectory(){const b=$('#netRefresh');if(b){b.disabled=true;b.textContent='BUSCANDO...'}try{await startNetDirectory(true)}finally{if(b){b.disabled=false;b.textContent='ATUALIZAR'}}}
function makeRoomCode(){return 'VS-'+Math.random().toString(36).slice(2,10).toUpperCase().padEnd(8,'X').slice(0,8)}
async function updateRoomDirectory(status=null){
 if(!NET.roomRef||!NET.fsApi)return;
 const patch={playerCount:Math.max(1,Math.min(NET.maxPlayers,NET.roster.size||1)),hostName:NET.name||'HOST',lastSeen:NET.fsApi.serverTimestamp(),updatedAt:NET.fsApi.serverTimestamp()};
 if(status)patch.status=status;
 await NET.fsApi.updateDoc(NET.roomRef,patch);
}
function startRoomHeartbeat(){if(NET.roomHeartbeatTimer)clearInterval(NET.roomHeartbeatTimer);NET.roomHeartbeatTimer=setInterval(()=>updateRoomDirectory().catch(e=>console.warn('Heartbeat Firestore:',e)),18000)}
function stopNetDirectory(){if(NET.roomsUnsub){try{NET.roomsUnsub()}catch(_){}NET.roomsUnsub=null}if(NET.roomsPruneTimer){clearInterval(NET.roomsPruneTimer);NET.roomsPruneTimer=null}NET.roomsData=[]}

/* ========== PEERJS / ONLINE 1v1 E 2v2 ========== */
let peerLibraryPromise=null;
function loadPeerLibrary(){
 if(window.Peer)return Promise.resolve(window.Peer);
 if(peerLibraryPromise)return peerLibraryPromise;
 peerLibraryPromise=new Promise((resolve,reject)=>{const urls=['https://unpkg.com/peerjs@1.5.5/dist/peerjs.min.js','https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js'];let i=0;const tryNext=()=>{if(window.Peer){resolve(window.Peer);return}if(i>=urls.length){reject(new Error('Não foi possível carregar PeerJS pelos CDNs disponíveis. Verifique sua internet.'));return}const script=document.createElement('script');script.src=urls[i++];script.async=true;script.crossOrigin='anonymous';script.onload=()=>window.Peer?resolve(window.Peer):tryNext();script.onerror=tryNext;document.head.appendChild(script)};tryNext()}).catch(error=>{peerLibraryPromise=null;throw error});
 return peerLibraryPromise;
}
function netStatus(message,kind=''){const el=$('#netStatus');if(el){el.textContent=message;el.className='net-status'+(kind?' '+kind:'')}}
function netName(){return String($('#netName')?.value||'Soldado').trim().replace(/[<>]/g,'').slice(0,16)||'Soldado'}
const teamForSlot=slot=>slot%2===0?'A':'B';
function netRoomSlots(){const out=[];for(let slot=0;slot<NET.maxPlayers;slot++){const player=[...NET.roster.values()].find(p=>p.slot===slot);out.push({slot,team:teamForSlot(slot),player})}return out}
function renderNetRoster(){
 const panel=$('#netRoomPanel'),slots=$('#netSlots'),start=$('#netStart'),leave=$('#netLeave');if(!panel||!slots)return;
 panel.hidden=!NET.enabled;leave.hidden=!NET.enabled;$('#netHost').disabled=NET.enabled;$('#netJoin').disabled=NET.enabled;$('#netSize').disabled=NET.enabled;$('#netCode').disabled=NET.enabled;
 if(!NET.enabled)return;
 $('#netRoomCode').textContent=NET.roomId||'...';$('#netRoomInfo').textContent=(NET.role==='host'?'HOST':'PLAYER')+' · '+(NET.maxPlayers===2?'1v1':'2v2')+' · '+NET.roster.size+'/'+NET.maxPlayers+' JOGADORES';
 slots.innerHTML='';for(const item of netRoomSlots()){const div=document.createElement('div');div.className='net-slot '+(item.team==='A'?'a':'b');const name=item.player?item.player.name:(item.slot===0?'HOST':'VAGA LIVRE');const status=item.player?(item.player.connected===false?' · desconectado':' · conectado'):' · aguardando';div.textContent=`${item.slot+1}. LADO ${item.team} — ${name}${status}`;slots.append(div)}
 const full=NET.roster.size>=NET.maxPlayers;start.hidden=NET.role!=='host';start.disabled=!(NET.role==='host'&&full&&!NET.started);start.textContent=full?'INICIAR PARTIDA':'AGUARDANDO JOGADORES';
}
function renderOnlineHud(){const panel=$('#netHud');if(!panel)return;if(!NET.enabled||!NET.started){panel.hidden=true;panel.replaceChildren();return}panel.hidden=false;panel.replaceChildren();const rows=[];for(const meta of NET.roster.values()){const state=meta.id===NET.localId?localNetState():NET.remotePlayers.get(meta.id);if(!state)continue;rows.push({id:meta.id,name:meta.name,team:meta.team,state})}rows.sort((a,b)=>a.team.localeCompare(b.team)||a.name.localeCompare(b.name));for(const p of rows){const s=p.state,action=s.dead?'ELIMINADO':s.action==='rl'||s.action==='rm'?'RECARREGANDO':s.action==='grenade'?'GRANADA':s.action==='draw'?'TROCANDO':s.action==='insp'?'INSPECIONANDO':s.aim?'MIRANDO':s.firing?'ATIRANDO':s.sprint?'CORRENDO':s.crouch?'AGACHADO':'MOVENDO';const row=document.createElement('div');row.className='net-hud-row '+(p.team==='A'?'a':'b');const title=document.createElement('strong');title.textContent=(p.team==='A'?'A':'B')+' · '+String(p.name||'Soldado').slice(0,16);const detail=document.createElement('span');detail.textContent=(TZ.idx[s.weapon]?.name||s.weapon||'Sem arma')+' · '+action;const hp=document.createElement('i');hp.style.width=Math.max(0,Math.min(100,Number(s.hp)||0))+'%';row.append(title,detail,hp);panel.append(row)}}
function netPeerError(err){const msg=err&&err.type?err.type:err&&err.message?err.message:'erro desconhecido';console.warn('PeerJS:',err);if(msg==='peer-unavailable')netStatus('Sala não encontrada. Confira o código e tente novamente.','net-wait');else if(msg==='browser-incompatible')netStatus('Este navegador não oferece suporte ao WebRTC necessário.','net-wait');else if(msg==='network'||msg==='server-error'||msg==='socket-error')netStatus('Falha na conexão com o servidor de sinalização. Tente novamente.','net-wait');else netStatus('Conexão online: '+msg,'net-wait')}
function netResetState(){if(NET.roomHeartbeatTimer){clearInterval(NET.roomHeartbeatTimer);NET.roomHeartbeatTimer=null}for(const c of NET.conns.values())try{c.close()}catch(_){}if(NET.conn)try{NET.conn.close()}catch(_){}if(NET.peer&&!NET.peer.destroyed)try{NET.peer.destroy()}catch(_){}NET.enabled=false;NET.role='';NET.peer=null;NET.conn=null;NET.conns.clear();NET.roster.clear();NET.remotePlayers.forEach((rp,id)=>removeRemoteActor(id));NET.localId='';NET.hostId='';NET.peerId='';NET.roomId='';NET.roomRef=null;NET.slot=0;NET.team='A';NET.started=false;NET.mode='slaughter';NET.stateAcc=0;NET.matchAcc=0;NET.pendingRespawn=false;NET.nextShotAt.clear();NET.shotSeq=NET.grenadeSeq=0;NET.roomClosing=false;renderNetRoster()}
function netBroadcast(packet,excludeId=null){if(NET.role!=='host')return;for(const[id,c]of NET.conns){if(id===excludeId||!c||!c.open)continue;try{c.send(packet)}catch(e){console.warn('Falha ao enviar pacote a',id,e)}}}
function netSendHost(packet){if(NET.role!=='client'||!NET.conn||!NET.conn.open)return false;try{NET.conn.send(packet);return true}catch(e){console.warn(e);return false}}
function netSetRoster(list){if(!Array.isArray(list))return;const keep=new Set();for(const raw of list){if(!raw||!raw.id)continue;const p={id:String(raw.id),name:String(raw.name||'Soldado').slice(0,16),slot:Number(raw.slot)||0,team:raw.team==='B'?'B':'A',connected:raw.connected!==false,skin:raw.skin||null};NET.roster.set(p.id,p);keep.add(p.id)}for(const[id]of NET.roster)if(!keep.has(id))NET.roster.delete(id);for(const[id,rp]of [...NET.remotePlayers])if(!keep.has(id)){if(rp.carriedFlag)dropFlag(rp);removeRemoteActor(id)}renderNetRoster()}
function netPlayerList(){return [...NET.roster.values()].map(p=>({id:p.id,name:p.name,slot:p.slot,team:p.team,connected:p.connected!==false,skin:p.skin||null}))}
function attachHostConnection(conn){
 conn.on('open',()=>{
  if(NET.role!=='host'||NET.started||NET.roster.size>=NET.maxPlayers){try{conn.send({t:'reject',reason:NET.started?'A partida já começou.':'Sala cheia.'})}catch(_){}conn.close();return}
  const slot=netRoomSlots().find(x=>x.slot>0&&!x.player)?.slot;if(slot===undefined){try{conn.send({t:'reject',reason:'Sala cheia.'})}catch(_){}conn.close();return}
  const id=conn.peer,meta=conn.metadata||{},player={id,name:String(meta.name||'Jogador').replace(/[<>]/g,'').slice(0,16)||'Jogador',slot,team:teamForSlot(slot),connected:true,skin:meta.skin||null};NET.conns.set(id,conn);NET.roster.set(id,player);updateRoomDirectory(NET.started?'playing':'waiting').catch(e=>console.warn(e));
  conn.on('data',data=>handleNetPacket(data,id));
  conn.on('close',()=>{NET.conns.delete(id);NET.roster.delete(id);const leaving=NET.remotePlayers.get(id);if(leaving&&leaving.carriedFlag)dropFlag(leaving);removeRemoteActor(id);renderNetRoster();updateRoomDirectory(NET.started?'playing':'waiting').catch(e=>console.warn(e));netBroadcast({t:'roster',players:netPlayerList()});if(NET.started)netBroadcast({t:'feed',text:player.name+' saiu da sala.'})});
  conn.on('error',netPeerError);
  try{conn.send({t:'welcome',room:NET.roomId,hostId:NET.localId,maxPlayers:NET.maxPlayers,slot,team:player.team,mode:cfg.mode,players:netPlayerList()})}catch(e){console.warn(e)}
  netBroadcast({t:'roster',players:netPlayerList()});renderNetRoster();netStatus(player.name+' entrou na sala.','net-online');
 });
 conn.on('error',netPeerError);
}
async function createOnlineRoom(){
 const btn=$('#netHost');btn.disabled=true;netStatus('Conectando ao Firestore e ao servidor PeerJS...');
 try{
  const fs=await ensureVoxelFirestore();const PeerCtor=await loadPeerLibrary();if(!window.isSecureContext&&location.hostname!=='localhost')throw new Error('O modo multiplayer exige HTTPS (ou localhost) para usar WebRTC.');
  netResetState();NET.enabled=true;NET.role='host';NET.maxPlayers=Number($('#netSize').value)===4?4:2;NET.name=netName();NET.mode=cfg.mode;
  const peer=new PeerCtor(undefined,{debug:1});NET.peer=peer;
  const opened=await new Promise((resolve,reject)=>{let done=false;const timer=setTimeout(()=>{if(!done){done=true;reject(new Error('Tempo esgotado ao conectar ao PeerJS.'))}},16000);peer.on('open',id=>{if(done)return;done=true;clearTimeout(timer);resolve(id)});peer.on('error',err=>{if(done){netPeerError(err);return}done=true;clearTimeout(timer);reject(err)})});
  NET.localId=opened;NET.hostId=opened;NET.peerId=opened;NET.roomId=makeRoomCode();NET.slot=0;NET.team='A';NET.roster.set(opened,{id:opened,name:NET.name,slot:0,team:'A',connected:true,skin:cfg.skin});
  NET.roomRef=fs.doc(NET.fsDb,VOXEL_ROOMS_COLLECTION,NET.roomId);
  await fs.setDoc(NET.roomRef,{roomCode:NET.roomId,peerId:NET.peerId,hostName:NET.name,maxPlayers:NET.maxPlayers,playerCount:1,status:'waiting',gameMode:cfg.mode,createdAt:fs.serverTimestamp(),updatedAt:fs.serverTimestamp(),lastSeen:fs.serverTimestamp()});
  peer.on('connection',attachHostConnection);peer.on('disconnected',()=>{netStatus('Sinalização PeerJS desconectada. Tentando reconectar...','net-wait');try{peer.reconnect()}catch(_){}});peer.on('error',netPeerError);peer.on('close',()=>{if(NET.role==='host'&&NET.roomRef)NET.fsApi.deleteDoc(NET.roomRef).catch(()=>{})});
  startRoomHeartbeat();$('#netRoomPanel').hidden=false;renderNetRoster();netStatus('Servidor criado no Firestore. Compartilhe o código e aguarde '+(NET.maxPlayers-1)+' jogador(es).','net-online');
 }catch(e){if(NET.peer&&!NET.peer.destroyed)try{NET.peer.destroy()}catch(_){}if(NET.roomRef&&NET.fsApi)NET.fsApi.deleteDoc(NET.roomRef).catch(()=>{});NET.peer=null;NET.enabled=false;NET.role='';NET.roomRef=null;renderNetRoster();netStatus('Não foi possível criar o servidor: '+e.message,'net-wait');console.error(e)}finally{btn.disabled=NET.enabled}
}
async function joinOnlineRoom(roomCodeOverride=null){
 const btn=$('#netJoin'),room=String(roomCodeOverride||$('#netCode').value||'').trim().toUpperCase().replace(/\s+/g,'');if(!room){netStatus('Digite o código da sala primeiro.','net-wait');return}
 btn.disabled=true;netStatus('Buscando '+room+' no Firestore...');
 try{
  const fs=await ensureVoxelFirestore();const ref=fs.doc(NET.fsDb,VOXEL_ROOMS_COLLECTION,room);const roomSnap=await fs.getDoc(ref);
  if(!roomSnap.exists())throw new Error('Servidor não encontrado no Firestore. Confira o código.');
  const roomData=roomSnap.data()||{};if(roomData.status!=='waiting')throw new Error('Este servidor já está em partida.');
  if((Number(roomData.playerCount)||1)>=(Number(roomData.maxPlayers)||2))throw new Error('Este servidor está cheio.');
  if(!roomData.peerId)throw new Error('O servidor não publicou um Peer ID válido.');
  const PeerCtor=await loadPeerLibrary();if(!window.isSecureContext&&location.hostname!=='localhost')throw new Error('O modo multiplayer exige HTTPS (ou localhost) para usar WebRTC.');
  netResetState();NET.enabled=true;NET.role='client';NET.name=netName();NET.roomId=room;NET.peerId=String(roomData.peerId);
  const peer=new PeerCtor(undefined,{debug:1});NET.peer=peer;peer.on('error',netPeerError);peer.on('disconnected',()=>{netStatus('Sinalização PeerJS desconectada. Tentando reconectar...','net-wait');try{peer.reconnect()}catch(_){}});
  const ownId=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('Tempo esgotado ao conectar ao PeerJS.')),14000);peer.on('open',id=>{clearTimeout(timer);resolve(id)})});NET.localId=ownId;
  const conn=peer.connect(NET.peerId,{reliable:true,serialization:'json',metadata:{name:NET.name,skin:cfg.skin,protocol:2,room}});NET.conn=conn;
  let welcomed=false;const welcomeTimer=setTimeout(()=>{if(!welcomed&&NET.enabled){netStatus('O host não respondeu. Confira se o servidor ainda está aberto.','net-wait');try{conn.close()}catch(_){}netResetState();btn.disabled=false}},16000);
  conn.on('open',()=>netStatus('Conexão estabelecida. Aguardando confirmação do host...','net-wait'));
  conn.on('data',data=>{if(data&&data.t==='welcome'){welcomed=true;clearTimeout(welcomeTimer)}handleNetPacket(data,NET.peerId)});
  conn.on('close',()=>{clearTimeout(welcomeTimer);btn.disabled=false;if(NET.enabled){netStatus('Conexão com o host foi encerrada.','net-wait');NET.started=false;run=false;resetHeldInputs();$('#roundEnd').hidden=true;$('#deathScreen').hidden=true;$('#deathActions').hidden=true;netResetState();menu.hidden=false;ui.hidden=true;show('m5');startNetDirectory().catch(e=>netStatus(e.message,'net-wait'))}});
  conn.on('error',netPeerError);
  $('#netCode').value=room;$('#netRoomPanel').hidden=false;$('#netRoomCode').textContent=room;$('#netRoomInfo').textContent='PLAYER · CONECTANDO';$('#netStart').hidden=true;$('#netLeave').hidden=false;
 }catch(e){if(NET.peer&&!NET.peer.destroyed)try{NET.peer.destroy()}catch(_){}NET.peer=null;NET.conn=null;NET.enabled=false;NET.role='';NET.peerId='';NET.roomId='';NET.roomRef=null;renderNetRoster();netStatus('Não foi possível entrar: '+e.message,'net-wait');console.error(e);btn.disabled=false}
}
function hostRemovePlayer(id){const conn=NET.conns.get(id),leaving=NET.remotePlayers.get(id);if(leaving&&leaving.carriedFlag)dropFlag(leaving);if(conn)try{conn.close()}catch(_){}NET.conns.delete(id);NET.roster.delete(id);removeRemoteActor(id);renderNetRoster();updateRoomDirectory(NET.started?'playing':'waiting').catch(e=>console.warn(e));netBroadcast({t:'roster',players:netPlayerList()})}
function netSend(packet){if(!NET.enabled)return false;if(NET.role==='host'){if(packet.t==='shot')hostHandleShot(NET.localId,packet);else if(packet.t==='grenade')hostHandleGrenade(NET.localId,packet);return true}return netSendHost(packet)}
function applyNetPose(rp,data,authoritative=false){
 if(!rp||!data)return;const x=Number(data.x),z=Number(data.z),y=Number(data.y);if(Number.isFinite(x)&&Number.isFinite(z)&&x>1&&x<MW-1&&z>1&&z<MH-1){const dist=Math.hypot(x-rp.x,z-rp.z);if(authoritative||!NET.started||dist<14){rp.x=x;rp.z=z;rp.y=Number.isFinite(y)?Math.max(hgt(x,z)-.1,Math.min(hgt(x,z)+2.5,y)):hgt(x,z);rp.tx=x;rp.tz=z;rp.ty=rp.y}}
  if(Number.isFinite(data.yaw))rp.yaw=data.yaw;if(Number.isFinite(data.pitch))rp.pitch=Math.max(-1.5,Math.min(1.5,data.pitch));rp.crouch=!!data.crouch;rp.sprint=!!data.sprint;rp.moving=Math.max(0,Math.min(1,Number(data.moving)||0));rp.aim=!!data.aim;rp.firing=!!data.firing;rp.lean=Math.max(-1,Math.min(1,Number(data.lean)||0));rp.action=String(data.action||'').slice(0,12);rp.actionProgress=Math.max(0,Math.min(1,Number(data.actionProgress)||0));rp.weapon=String(data.weapon||'');rp.weaponMode=Number(data.weaponMode)||0;rp.ammo=Number(data.ammo)||0;rp.reserve=Number(data.reserve)||0;rp.grenades=Number(data.grenades)||0;rp.carried=!!data.carried;
  if(authoritative){rp.hp=Math.max(0,Math.min(100,Number(data.hp)||0));rp.ar=Math.max(0,Math.min(100,Number(data.ar)||0));rp.dead=!!data.dead;if(rp.dead&&rp.g)rp.g.rotation.x=-1.38}
  if(data.shotSeq!==undefined&&Number(data.shotSeq)!==rp.shotSeq){rp.shotSeq=Number(data.shotSeq)||0;rp.flashT=.08}
  if(data.grenadeSeq!==undefined)rp.grenadeSeq=Number(data.grenadeSeq)||0;
}
function localNetState(){const w=G(),a=Pl.act||{};return{x:Pl.x,y:Pl.y,z:Pl.z,yaw:Pl.yaw,pitch:Pl.pitch,crouch:!!Pl.eyeCrouch,sprint:!!sprint,moving:mvAmt||0,aim:!!aimOn,firing:!!firing,lean:Pl.leanV||0,action:a.n||'',actionProgress:a.d?Math.max(0,Math.min(1,a.t/a.d)):0,weapon:w?w.id:'',weaponMode:w?w.mode:0,ammo:w?w.a:0,reserve:w?w.r:0,grenades:Pl.gr,carried:!!Pl.carriedFlag,shotSeq:NET.shotSeq,grenadeSeq:NET.grenadeSeq,skin:cfg.skin,hp:Pl.hp,ar:Pl.ar,dead:!!Pl.dead}}
function netSerializedPlayers(){const out=[];const local=NET.roster.get(NET.localId);if(local)out.push({...local,state:localNetState()});for(const[id,rp]of NET.remotePlayers){const meta=NET.roster.get(id)||{id,name:rp.name,slot:rp.slot,team:rp.team,connected:true};out.push({...meta,state:{x:rp.x,y:rp.y,z:rp.z,yaw:rp.yaw,pitch:rp.pitch,crouch:rp.crouch,sprint:rp.sprint,moving:rp.moving,aim:rp.aim,firing:rp.firing,lean:rp.lean,action:rp.action,actionProgress:rp.actionProgress||0,weapon:rp.weapon,weaponMode:rp.weaponMode,ammo:rp.ammo,reserve:rp.reserve,grenades:rp.grenades,carried:!!rp.carriedFlag,shotSeq:rp.shotSeq,grenadeSeq:rp.grenadeSeq,hp:rp.hp,ar:rp.ar,dead:rp.dead,skin:rp.skin}})}return out}
function serializedFlags(){return Object.values(flags).filter(Boolean).map(f=>({team:f.team,x:f.x,z:f.z,atBase:f.atBase,carrierId:f.carrier===Pl?NET.localId:f.carrier&&f.carrier.id||null}))}
function applyNetFlags(list){if(!Array.isArray(list))return;for(const d of list){const f=flags[d.team];if(!f)continue;if(f.carrier)f.carrier.carriedFlag=null;f.carrier=null;f.atBase=!!d.atBase;f.x=Number(d.x)||f.homeX;f.z=Number(d.z)||f.homeZ;if(d.carrierId){const a=d.carrierId===NET.localId?Pl:NET.remotePlayers.get(d.carrierId);if(a){f.carrier=a;a.carriedFlag=f;f.atBase=false}}syncFlagVisual(f)}}
function applyNetworkRosterSnapshot(list){if(!Array.isArray(list))return;for(const player of list){if(!player||!player.id||player.id===NET.localId)continue;const rp=NET.remotePlayers.get(player.id)||{id:player.id,name:player.name,slot:player.slot,team:player.team,x:MW*.75,y:0,z:MH*.5,tx:MW*.75,ty:0,tz:MH*.5,hp:100,ar:50};rp.name=player.name||rp.name;rp.slot=player.slot||0;rp.team=player.team||rp.team;rp.skin=player.skin||rp.skin;NET.remotePlayers.set(player.id,rp);if(player.state)applyNetPose(rp,player.state,true);ensureRemoteActor({...player,skin:rp.skin});}const ids=new Set(list.map(x=>x.id));for(const[id,rp]of [...NET.remotePlayers])if(!ids.has(id)){if(rp.carriedFlag)dropFlag(rp);removeRemoteActor(id)}}
function hostSendSnapshot(){const packet={t:'snapshot',players:netSerializedPlayers(),match:{time:MATCH.time,score:MATCH.score,caps:MATCH.caps,mode:cfg.mode,ended:MATCH.ended},flags:serializedFlags(),mortars:mortars.map(mortarData),scorches:serializedScorches()};netBroadcast(packet)}
function sendNetworkTick(dt){if(!NET.enabled||!NET.started)return;NET.stateAcc+=dt;NET.matchAcc+=dt;if(NET.stateAcc<.066)return;NET.stateAcc=0;
 if(NET.role==='client'){if(NET.conn&&NET.conn.open)netSendHost({t:'state',state:localNetState()});renderOnlineHud()}
 else if(NET.role==='host'){const host=NET.roster.get(NET.localId);if(host)host.skin=cfg.skin;renderOnlineHud();hostSendSnapshot();}
}
function applyMatchState(m){if(!m)return;MATCH.time=Math.max(0,Number(m.time)||0);MATCH.score.A=Number(m.score?.A)||0;MATCH.score.B=Number(m.score?.B)||0;MATCH.caps.A=Number(m.caps?.A)||0;MATCH.caps.B=Number(m.caps?.B)||0;if(m.mode)cfg.mode=m.mode;}
function handleIncomingDamage(packet){if(packet.score){MATCH.score.A=Number(packet.score.A)||0;MATCH.score.B=Number(packet.score.B)||0}const id=packet.id;if(id===NET.localId){const wasDead=Pl.dead;Pl.hp=Math.max(0,Number(packet.hp)||0);Pl.ar=Math.max(0,Number(packet.ar)||0);if(packet.dead&&!wasDead){Pl.mortarOperatingId=null;$('#mortarPanel').hidden=true;Pl.hp=0;Pl.dead=true;Pl.d++;Pl.rt=3;dropFlag(Pl);resetHeldInputs();Pl.act=null;aimOn=false;resetWeaponPose();$('#deathScreen').hidden=false;$('#deathActions').hidden=true;document.exitPointerLock&&document.exitPointerLock();tone(620,.42,.025,'sine')}else if(!packet.dead)Pl.dead=false;
 }else{const rp=NET.remotePlayers.get(id);if(rp){rp.hp=Math.max(0,Number(packet.hp)||0);rp.ar=Math.max(0,Number(packet.ar)||0);rp.dead=!!packet.dead;if(rp.dead&&rp.carriedFlag)dropFlag(rp)}}}
function localRespawnFromPacket(state){resetHeldInputs();const p=state||{};Object.assign(Pl,{x:Number(p.x)||Pl.x,z:Number(p.z)||Pl.z,y:Number.isFinite(+p.y)?+p.y:hgt(Pl.x,Pl.z),vy:0,hp:100,ar:50,gr:2,st:100,dead:false,rt:0,on:true,carriedFlag:null,yaw:0,pitch:0,rec:0,shake:0,eye:1.62,eyeCrouch:false,leanV:0,leanSh:0,act:null,fcd:0,dryT:0,burst:0});WS.forEach(w=>{if(w){w.a=w.st.mag;w.r=w.st.mag*4;w.mode=0;w.zi=0;w.sp=0}});resetWeaponPose();setW(0,1,true);if(cam){cam.position.set(Pl.x,Pl.y+Pl.eye,Pl.z);cam.rotation.set(0,0,0);cam.fov=75;cam.updateProjectionMatrix()}camBob=0;punch=bloom=sup=0;$('#deathScreen').hidden=true;$('#deathActions').hidden=true;NET.pendingRespawn=false;}
function hostRespawnRemote(id){const rp=NET.remotePlayers.get(id);if(!rp||!rp.dead||MATCH.ended)return;const avoid=[Pl,...[...NET.remotePlayers.values()].filter(x=>x.id!==id&&!x.dead),...bots.filter(b=>!b.dead)],p=spawnPos(avoid,rp.team==='B');Object.assign(rp,{x:p[0],z:p[1],y:hgt(p[0],p[1]),tx:p[0],tz:p[1],ty:hgt(p[0],p[1]),hp:100,ar:50,dead:false,grenades:2,ammo:0,reserve:0,lastShotSeq:0,lastGrenadeSeq:0,crouch:false,sprint:false,aim:false,firing:false,action:'',carriedFlag:null});netBroadcast({t:'respawn',id,state:{x:rp.x,y:rp.y,z:rp.z}})}
function hostHandleShot(id,packet){const rp=NET.remotePlayers.get(id);if(!rp||rp.dead||!NET.started||!packet||!TZ.idx[packet.weapon]||rp.ammo<=0||rp.weapon&&rp.weapon!==packet.weapon)return;const seq=Number(packet.seq)||0;if(seq&&seq<=(rp.lastShotSeq||0))return;const st=TZ.stats(packet.weapon,packet.att||{}),now=Date.now(),last=NET.nextShotAt.get(id)||0,minGap=Math.max(28,60000/Math.max(80,st.rpm||450)*.72);if(now-last<minGap)return;const o=packet.origin||{},origin=V(Number(o.x),Number(o.y),Number(o.z));if(!Number.isFinite(origin.x)||!Number.isFinite(origin.y)||!Number.isFinite(origin.z)||origin.distanceTo(V(rp.x,rp.y+1.5,rp.z))>4.8)return;const dirs=Array.isArray(packet.dirs)?packet.dirs.slice(0,16):[],valid=[];for(const raw of dirs){if(!Array.isArray(raw)||raw.length<3)continue;const d=V(Number(raw[0]),Number(raw[1]),Number(raw[2]));if(!Number.isFinite(d.x+d.y+d.z)||d.lengthSq()<.1)continue;d.normalize();valid.push(d)}if(!valid.length)return;NET.nextShotAt.set(id,now);rp.lastShotSeq=seq||rp.lastShotSeq||0;rp.ammo=Math.max(0,(Number(rp.ammo)||0)-1);for(const d of valid)newBullet(origin,d,st,1,{id:packet.weapon},1,st.speed,rp.team,id);netBroadcast({t:'shotFx',from:id,weapon:packet.weapon,origin:{x:origin.x,y:origin.y,z:origin.z},dirs:valid.map(d=>[d.x,d.y,d.z])},id)}
function hostHandleGrenade(id,packet){const rp=NET.remotePlayers.get(id);if(!rp||rp.dead||!NET.started||rp.grenades<=0)return;const seq=Number(packet.seq)||0;if(seq&&seq<=(rp.lastGrenadeSeq||0))return;const o=packet.origin||{},d0=packet.dir||[],from=V(Number(o.x),Number(o.y),Number(o.z)),dir=V(Number(d0[0]),Number(d0[1]),Number(d0[2]));if(!Number.isFinite(from.x+from.y+from.z+dir.x+dir.y+dir.z)||from.distanceTo(V(rp.x,rp.y+1.4,rp.z))>4.5||dir.lengthSq()<.1)return;dir.normalize();rp.lastGrenadeSeq=seq||rp.lastGrenadeSeq||0;rp.grenades=Math.max(0,(Number(rp.grenades)||0)-1);const speed=Math.max(8,Math.min(16,Number(packet.speed)||13));throwGrenade(rp.team,from,dir,speed,id,false);netBroadcast({t:'grenadeFx',from:id,team:rp.team,origin:{x:from.x,y:from.y,z:from.z},dir:[dir.x,dir.y,dir.z],speed},id)}
function handleNetPacket(packet,fromId){if(!packet||typeof packet!=='object'||!packet.t)return;
 switch(packet.t){
  case 'welcome':if(NET.role==='client'){NET.hostId=packet.hostId||fromId;NET.roomId=packet.room||NET.roomId;NET.maxPlayers=Number(packet.maxPlayers)||2;NET.slot=Number(packet.slot)||1;NET.team=packet.team||teamForSlot(NET.slot);netSetRoster(packet.players||[]);$('#netRoomPanel').hidden=false;$('#netRoomCode').textContent=NET.roomId;$('#netRoomInfo').textContent='PLAYER · '+(NET.team==='A'?'LADO A':'LADO B')+' · AGUARDANDO HOST';$('#netStart').hidden=true;$('#netLeave').hidden=false;netStatus('Entrou na sala. Você está no Lado '+NET.team+'.','net-online')}break;
  case 'reject':netStatus(packet.reason||'O host recusou a conexão.','net-wait');if(NET.conn)NET.conn.close();break;
  case 'roster':netSetRoster(packet.players||[]);if(NET.role==='client')netStatus('Sala conectada · '+NET.roster.size+'/'+NET.maxPlayers+' jogadores.','net-online');break;
  case 'state':if(NET.role==='host'&&NET.started){let rp=NET.remotePlayers.get(fromId);const meta=NET.roster.get(fromId);if(!rp){rp={id:fromId,name:meta?.name||'Jogador',team:meta?.team||'B',slot:meta?.slot||1,x:MW*.75,y:0,z:MH*.5,tx:MW*.75,ty:0,tz:MH*.5,hp:100,ar:50,dead:false};NET.remotePlayers.set(fromId,rp);ensureRemoteActor(meta||rp)}applyNetPose(rp,packet.state,false);rp.skin=packet.state?.skin||rp.skin;}
   break;
  case 'start':if(NET.role==='client')startOnlineRoundClient(packet).catch(e=>{console.error(e);netStatus('Erro ao iniciar partida: '+e.message,'net-wait')});break;
  case 'snapshot':if(NET.role==='client'&&NET.started){applyNetworkRosterSnapshot(packet.players||[]);applyMatchState(packet.match);applyNetFlags(packet.flags||[]);applyMortarSnapshot(packet.mortars||[]);applyScorchSnapshot(packet.scorches||[]);renderOnlineHud()}break;
  case 'shot':if(NET.role==='host')hostHandleShot(fromId,packet);break;
  case 'shotFx':if(NET.role==='client'&&packet.from!==NET.localId){const o=packet.origin||{};const origin=V(+o.x,+o.y,+o.z);for(const a of packet.dirs||[])spawnCosmeticBullet(origin,V(+a[0],+a[1],+a[2]),packet.weapon)}break;
  case 'grenade':if(NET.role==='host')hostHandleGrenade(fromId,packet);break;
  case 'grenadeFx':if(NET.role==='client'&&packet.from!==NET.localId){const o=packet.origin||{},d=packet.dir||[];throwGrenade(packet.team||'B',V(+o.x,+o.y,+o.z),V(+d[0],+d[1],+d[2]),Number(packet.speed)||13,packet.from,true)}break;
  case 'grenadeExplode':break;
  case 'mortarPlaceRequest':if(NET.role==='host')hostHandleMortarPlace(fromId);break;
  case 'mortarPlaced':if(NET.role==='client'&&packet.m){const m=createMortar(packet.m);mortarAudioPlay('load');if(m.ownerId===NET.localId){stopWeaponForMortar();Pl.mortarKit=0;Pl.mortarOperatingId=m.id;$('#mortarPanel').hidden=false;updateMortarPanel()}}break;
  case 'mortarAimRequest':if(NET.role==='host')hostHandleMortarAim(fromId,packet);break;
  case 'mortarAim':{const m=mortarById(packet.id);if(m){const yaw=Number.isFinite(+packet.yaw)?+packet.yaw:m.yaw,el=Number.isFinite(+packet.elevation)?+packet.elevation:m.elevation,aim=constrainMortarAim(m,yaw,el);m.yaw=aim.yaw;m.elevation=aim.elevation;syncMortarVisual(m)}}break;
  case 'mortarFireRequest':if(NET.role==='host')hostHandleMortarFire(fromId,packet);break;
  case 'mortarFireStart':if(NET.role==='client'){const m=mortarById(packet.id);if(m){m.ammo=Number.isFinite(+packet.ammo)?+packet.ammo:m.ammo;m.fireElapsed=0;m.fireStartedAt=performance.now();m.pendingShot=null;syncMortarVisual(m);mortarAudioPlay('load')}}break;
  case 'mortarLaunch':if(NET.role==='client'){const p=packet.p||{},v=packet.v||{};spawnMortarShell(V(+p.x,+p.y,+p.z),V(+v.x,+v.y,+v.z),packet.team||'A',true);playOfficialMortarMuzzleFX(V(+p.x,+p.y,+p.z),V(+v.x,+v.y,+v.z));const m=mortarById(packet.id);if(m&&Number.isFinite(+packet.ammo))m.ammo=+packet.ammo;mortarAudioPlay('fire')}break;
  case 'mortarImpact':if(NET.role==='client'){const p=packet.p||{};mortarImpactVisual(V(+p.x,+p.y,+p.z),packet.id,packet.expiresAt)}break;
  case 'blastFx':if(NET.role==='client'){const p=packet.p||{};playOfficialExplosionFX(V(+p.x,+p.y,+p.z),Number(packet.radius)||7)}break;
  case 'mortarReloadRequest':if(NET.role==='host')hostHandleMortarReload(fromId,packet);break;
  case 'mortarReload':{const m=mortarById(packet.id);if(m){m.reloadUntil=Number(packet.reloadUntil)||Date.now()+4200;mortarAudioPlay('load')}}break;
  case 'damage':if(NET.role==='client')handleIncomingDamage(packet);break;
  case 'respawnRequest':if(NET.role==='host')hostRespawnRemote(fromId);break;
  case 'respawn':if(packet.id===NET.localId&&NET.role==='client')localRespawnFromPacket(packet.state);else{const rp=NET.remotePlayers.get(packet.id);if(rp){Object.assign(rp,{hp:100,ar:50,dead:false,carriedFlag:null});applyNetPose(rp,packet.state,true)}}break;
  case 'match':if(NET.role==='client'){applyMatchState(packet.match);applyNetFlags(packet.flags||[])}break;
  case 'roundEnd':if(NET.role==='client'){applyMatchState(packet.match);finishMatch(packet.winner,true)}break;
  case 'feed':if(packet.text)feed(packet.text);break;
  case 'roomClosed':netStatus('O host encerrou a sala.','net-wait');NET.started=false;run=false;resetHeldInputs();$('#roundEnd').hidden=true;$('#deathScreen').hidden=true;$('#deathActions').hidden=true;menu.hidden=false;ui.hidden=true;netLeave(false);show('m5');startNetDirectory().catch(e=>netStatus(e.message,'net-wait'));break;
  case 'leave':if(NET.role==='host')hostRemovePlayer(fromId);break;
 }
}
async function prepareOnlineRuntime(){if(!inited)init();if(AC&&AC.state==='suspended')await AC.resume();if(!AC){AC=new(window.AudioContext||window.webkitAudioContext)();NB=AC.createBuffer(1,AC.sampleRate,AC.sampleRate);const d=NB.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1}if(!WS[0]||WS[0].id!==cfg.ld.p.id||WS[1].id!==cfg.ld.s.id||JSON.stringify(WS[0].sel)!==JSON.stringify(cfg.ld.p.att)||JSON.stringify(WS[1].sel)!==JSON.stringify(cfg.ld.s.att)||WS[0].skin!==cfg.skin){await equipAll(true);WS.forEach(w=>w.skin=cfg.skin)}}
function clearBotsOnline(){for(const b of bots){if(b.carriedFlag)dropFlag(b);scene.remove(b.g)}bots.length=0}
function startRoundUI(){if(NET.enabled)stopNetDirectory();menu.hidden=true;ui.hidden=false;$('#deathScreen').hidden=true;$('#deathActions').hidden=true;$('#roundEnd').hidden=true;$('#bRematch').disabled=false;$('#bRematch').textContent='NOVA PARTIDA';renderOnlineHud();placeScreenToggle('game');syncScreenBtn();run=true;clock.getDelta()}
async function startOnlineRoundHost(){if(NET.role!=='host'||NET.roster.size<NET.maxPlayers)return;const button=$('#netStart');button.disabled=true;button.textContent='PREPARANDO...';try{await prepareOnlineRuntime();clearBotsOnline();NET.started=true;NET.team='A';NET.mode=cfg.mode;updateRoomDirectory('playing').catch(e=>console.warn('Firestore room update:',e));NET.stateAcc=NET.matchAcc=0;NET.shotSeq=NET.grenadeSeq=0;NET.nextShotAt.clear();resetMatch(true);const used=[Pl];for(const[id,meta]of NET.roster){if(id===NET.localId)continue;let rp=NET.remotePlayers.get(id);if(!rp){rp={id,name:meta.name,team:meta.team,slot:meta.slot,x:MW*.75,y:0,z:MH*.5,tx:MW*.75,ty:0,tz:MH*.5,hp:100,ar:50,dead:false};NET.remotePlayers.set(id,rp)}rp.name=meta.name;rp.team=meta.team;const pos=spawnPos(used,rp.team==='B');Object.assign(rp,{x:pos[0],z:pos[1],y:hgt(pos[0],pos[1]),tx:pos[0],tz:pos[1],ty:hgt(pos[0],pos[1]),yaw:rp.team==='A'?0:Math.PI,hp:100,ar:50,dead:false,grenades:2,ammo:0,reserve:0,lastShotSeq:0,lastGrenadeSeq:0,crouch:false,sprint:false,aim:false,firing:false,action:'',actionProgress:0,weapon:'',carriedFlag:null});used.push(rp);await ensureRemoteActor(meta)}
  const players=[{...NET.roster.get(NET.localId),state:localNetState()}];for(const[id,rp]of NET.remotePlayers){const meta=NET.roster.get(id);if(meta)players.push({...meta,state:{x:rp.x,y:rp.y,z:rp.z,yaw:rp.yaw,pitch:0,crouch:false,sprint:false,moving:0,aim:false,firing:false,lean:0,action:'',weapon:'',ammo:0,reserve:0,grenades:2,hp:100,ar:50,dead:false,skin:meta.skin||null}})}
  startRoundUI();netBroadcast({t:'start',mode:cfg.mode,players,match:{time:MATCH.time,score:MATCH.score,caps:MATCH.caps}});netStatus('Partida iniciada!','net-online');renderNetRoster();
 }catch(e){NET.started=false;button.disabled=false;button.textContent='TENTAR INICIAR';netStatus('Falha ao preparar jogo: '+e.message,'net-wait');throw e}}
async function startOnlineRoundClient(packet){if(NET.started)return;await prepareOnlineRuntime();clearBotsOnline();NET.mode=packet.mode||cfg.mode;cfg.mode=NET.mode;const me=(packet.players||[]).find(p=>p.id===NET.localId);NET.slot=Number(me?.slot)||NET.slot;NET.team=me?.team||teamForSlot(NET.slot);NET.started=true;NET.shotSeq=NET.grenadeSeq=0;NET.stateAcc=NET.matchAcc=0;resetMatch(true);const st=me?.state||{};localRespawnFromPacket({...st,hp:100,ar:50});applyMatchState(packet.match||{});applyNetworkRosterSnapshot(packet.players||[]);startRoundUI();netSendHost({t:'state',state:localNetState()});netStatus('Você entrou na partida · Lado '+NET.team,'net-online')}
function netLeave(showStatus=true){if(!NET.enabled&&!NET.peer)return;const role=NET.role,roomRef=NET.roomRef,fs=NET.fsApi;if(role==='host'&&!NET.roomClosing)netBroadcast({t:'roomClosed'});else if(role==='client')netSendHost({t:'leave'});NET.roomClosing=true;if(role==='host'&&roomRef&&fs)fs.deleteDoc(roomRef).catch(e=>console.warn('Não foi possível remover a sala do Firestore:',e));for(const c of NET.conns.values())try{c.close()}catch(_){}if(NET.conn)try{NET.conn.close()}catch(_){}if(NET.peer)try{NET.peer.destroy()}catch(_){}netResetState();if(showStatus)netStatus('Você saiu do servidor.','net-wait')}
function makeShotPacket(origin,dirs,w){return{t:'shot',weapon:w.id,att:w.sel||{},origin:{x:origin.x,y:origin.y,z:origin.z},dirs:dirs.map(d=>[d.x,d.y,d.z]),seq:++NET.shotSeq}}
function spawnCosmeticBullet(origin,dir,weaponId){const s=TZ.stats(weaponId,{}),id=weaponId||'ak47',meta=TZ.idx[id]||{},color=parseInt(String(meta.tr||'#ffd080').replace('#',''),16)||0xffd080,m=new T.Mesh(new T.BoxGeometry(.012,.012,.7),new T.MeshBasicMaterial({color,transparent:true,opacity:.88}));m.position.copy(origin);scene.add(m);bul.push({p:origin.clone(),v:dir.clone().normalize().multiplyScalar(s.speed||260),s,own:1,m,pierce:1,tr:0,o0:origin.clone(),dm:1,w:{id},team:null,cosmetic:true})}
/* ========== INPUT ========== */
const ui=$('#ui'),menu=$('#menu'),js=$('#js'),jk=$('#jk');let jt=null,lt2=null,jc,lp,sprintBtn=false;
const look=(dx,dy)=>{const w=G(),z=w&&aimT>.5?aimInfo(w).z:1,s=.005*cfg.sens/Math.sqrt(z);Pl.yaw-=dx*s;Pl.pitch-=dy*s;Pl.pitch=Math.max(-1.5,Math.min(1.5,Pl.pitch))};
const controlTarget=e=>e.target&&e.target.closest&&e.target.closest('#deathScreen,#roundEnd,#mortarPanel,.b,button,input,select,label');
if('PointerEvent' in window){
 ui.addEventListener('pointerdown',e=>{
  if(e.pointerType==='mouse'||controlTarget(e))return;
  e.preventDefault();
  try{ui.setPointerCapture(e.pointerId)}catch(_){}
  if(e.clientX<innerWidth*.4&&jt==null){jt=e.pointerId;jc={x:e.clientX,y:e.clientY};js.hidden=false;js.style.left=e.clientX-50+'px';js.style.top=e.clientY-50+'px';jk.style.transform='none'}
  else if(lt2==null){lt2=e.pointerId;lp={x:e.clientX,y:e.clientY}}
 },{passive:false});
 ui.addEventListener('pointermove',e=>{
  if(e.pointerId!==jt&&e.pointerId!==lt2)return;e.preventDefault();
  if(e.pointerId===jt){let dx=(e.clientX-jc.x)/50,dy=(e.clientY-jc.y)/50;const l=Math.hypot(dx,dy);if(l>1){dx/=l;dy/=l}mv.x=dx;mv.y=-dy;jk.style.transform=`translate(${dx*30}px,${dy*30}px)`}
  else if(e.pointerId===lt2){look(e.clientX-lp.x,e.clientY-lp.y);lp={x:e.clientX,y:e.clientY}}
 },{passive:false});
 const pointerEnd=e=>{if(e.pointerId===jt){jt=null;mv.x=mv.y=0;js.hidden=true;jk.style.transform='none'}if(e.pointerId===lt2)lt2=null};
 ui.addEventListener('pointerup',pointerEnd);ui.addEventListener('pointercancel',pointerEnd);ui.addEventListener('lostpointercapture',pointerEnd);
}else{
 ui.addEventListener('touchstart',e=>{if(controlTarget(e))return;e.preventDefault();for(const t of e.changedTouches){if(t.clientX<innerWidth*.4&&jt==null){jt=t.identifier;jc={x:t.clientX,y:t.clientY};js.hidden=false;js.style.left=t.clientX-50+'px';js.style.top=t.clientY-50+'px';jk.style.transform='none'}else if(lt2==null){lt2=t.identifier;lp={x:t.clientX,y:t.clientY}}}},{passive:false});
 ui.addEventListener('touchmove',e=>{if(controlTarget(e))return;e.preventDefault();for(const t of e.changedTouches){if(t.identifier==jt){let dx=(t.clientX-jc.x)/50,dy=(t.clientY-jc.y)/50;const l=Math.hypot(dx,dy);if(l>1){dx/=l;dy/=l}mv.x=dx;mv.y=-dy;jk.style.transform=`translate(${dx*30}px,${dy*30}px)`}else if(t.identifier==lt2){look(t.clientX-lp.x,t.clientY-lp.y);lp={x:t.clientX,y:t.clientY}}}},{passive:false});
 const tend=e=>{for(const t of e.changedTouches){if(t.identifier==jt){jt=null;mv.x=mv.y=0;js.hidden=true}if(t.identifier==lt2)lt2=null}};ui.addEventListener('touchend',tend);ui.addEventListener('touchcancel',tend);
}
const controlReleases=new Map();function B(id,dn,up){const e=$('#'+id);let held=false,pointerId=null,lastPointer=null;const down=ev=>{ev.preventDefault();ev.stopPropagation();if(held)return;held=true;pointerId=ev.pointerId;lastPointer={x:ev.clientX,y:ev.clientY};e.classList.add('a');try{e.setPointerCapture(pointerId)}catch(_){}dn()};const move=ev=>{if(id!=='bF'||!held||ev.pointerId!==pointerId)return;ev.preventDefault();if(lastPointer){const dx=ev.clientX-lastPointer.x,dy=ev.clientY-lastPointer.y;if(dx||dy)look(dx,dy)}lastPointer={x:ev.clientX,y:ev.clientY}};const release=ev=>{if(!held)return;held=false;e.classList.remove('a');if(up)up();const pid=ev&&Number.isInteger(ev.pointerId)?ev.pointerId:pointerId;pointerId=null;lastPointer=null;if(pid!==null&&pid!==undefined&&e.hasPointerCapture&&e.hasPointerCapture(pid))try{e.releasePointerCapture(pid)}catch(_){}};controlReleases.set(id,release);e.addEventListener('pointerdown',down);e.addEventListener('pointermove',move);e.addEventListener('pointerup',release);e.addEventListener('pointercancel',release);e.addEventListener('lostpointercapture',release);}
B('bF',()=>{if(Pl.mortarOperatingId){fireMortar();return}firing=true;fire()},()=>{firing=false;if(G()&&G().st.modes[G().mode%G().st.modes.length]!='burst')Pl.burst=0});B('bJ',()=>keys.sp=1,()=>keys.sp=0);B('bR',reload);B('bW',()=>setW(1-cur));B('bI',inspect);B('bS',()=>{aimOn=!aimOn});B('bG',grenade);B('bC',()=>crouch=!crouch);B('bX',()=>{sprintBtn=!sprintBtn;if(sprintBtn){crouch=false;aimOn=false}},()=>{});B('bQ',()=>{Pl.leanSel=Pl.leanSel==-1?0:-1},()=>{});B('bE',()=>{Pl.leanSel=Pl.leanSel==1?0:1},()=>{});B('bM',toggleMode);B('bT',toggleMortar);
$('#mortarPanel').addEventListener('pointerdown',e=>e.stopPropagation());$('#mortarPanel').addEventListener('mousedown',e=>e.stopPropagation());$('#mortarPanel').addEventListener('touchstart',e=>e.stopPropagation(),{passive:true});$('#mortarFire').addEventListener('click',fireMortar);$('#mortarReload').addEventListener('click',reloadMortar);$('#mortarExit').addEventListener('click',()=>{Pl.mortarOperatingId=null;$('#mortarPanel').hidden=true;updateMortarProximity()});$('#mortarLeft').addEventListener('click',()=>rotateMortar(-.08,0));$('#mortarRight').addEventListener('click',()=>rotateMortar(.08,0));$('#mortarUp').addEventListener('click',()=>rotateMortar(0,.035));$('#mortarDown').addEventListener('click',()=>rotateMortar(0,-.035));
B('bP',()=>{returnToMainMenu();$('#bPlay').textContent='JOGAR'});
// Ações da tela de morte: o primeiro botão é um respawn, não reinicia a partida.
$('#bDeathRespawn').addEventListener('click',e=>{e.preventDefault();e.stopPropagation();if(!Pl.dead||MATCH.ended)return;respawnPlayer()});
$('#bDeathMenu').addEventListener('click',e=>{e.preventDefault();e.stopPropagation();returnToMainMenu()});

const KM={KeyW:'w',KeyA:'a',KeyS:'s',KeyD:'d',Space:'sp',ShiftLeft:'sh',KeyQ:'lq',KeyE:'le'};
addEventListener('keydown',e=>{if(KM[e.code])keys[KM[e.code]]=1;if(e.code==='KeyR')reload();if(e.code==='KeyF')inspect();if(e.code==='Digit1')setW(0);if(e.code==='Digit2')setW(1);if(e.code==='KeyG')grenade();if(e.code==='KeyC')crouch=!crouch;if(e.code==='KeyB')toggleMode();if(e.code==='KeyV')cycleZoom();if(e.code==='KeyK')toggleMortar();if(e.code==='Enter'&&Pl.mortarOperatingId)fireMortar();if(e.code==='KeyX')setW(1-cur);if(e.code==='Escape')resetHeldInputs()});
addEventListener('keyup',e=>{if(KM[e.code])keys[KM[e.code]]=0});addEventListener('mousemove',e=>{if(document.pointerLockElement)look(e.movementX,e.movementY)});
addEventListener('mousedown',e=>{if(!run||Pl.mortarOperatingId||e.target.closest('.b')||e.target.closest('#mortarPanel')||e.target.closest('#deathScreen')||e.target.closest('#roundEnd'))return;if(!document.pointerLockElement&&!('ontouchstart' in window)){ui.requestPointerLock();return}if(e.button==0){firing=true;fire()}if(e.button==2)aimOn=true});
addEventListener('mouseup',e=>{if(e.button===0){firing=false;Pl.burst=0}if(e.button===2)aimOn=false});addEventListener('contextmenu',e=>e.preventDefault());addEventListener('blur',resetHeldInputs);document.addEventListener('visibilitychange',()=>{if(document.hidden)resetHeldInputs()});document.addEventListener('pointerlockchange',()=>{if(!document.pointerLockElement&&!('ontouchstart' in window))resetHeldInputs()});
addEventListener('wheel',e=>{if(run)setW(1-cur)});
/* ========== MENU / LOADOUT 3D ========== */
let previewActive=false,previewScene=null,previewCam=null,previewWrap=null,previewRig=null,previewReq=0,previewYaw=.55,previewPitch=-.12,previewZoom=1,previewBase=1,loadoutSlot='p',gunType='all',gunQuery='';
const screenToggle=$('#screenToggle');
function placeScreenToggle(where){if(!screenToggle)return;const slot=$('#ldScreenSlot');if(where==='loadout'&&slot){slot.appendChild(screenToggle);screenToggle.classList.add('in-loadout');screenToggle.classList.remove('in-game')}else{document.body.appendChild(screenToggle);screenToggle.classList.remove('in-loadout');screenToggle.classList.toggle('in-game',where==='game')}}
const show=id=>{if(id!=='m4')leavePreview();['m1','m2','m3','m4','m5'].forEach(k=>$('#'+k).hidden=k!=id);placeScreenToggle(id==='m4'?'loadout':'menu')};
document.querySelectorAll('[data-back]').forEach(b=>b.onclick=()=>{if(b.closest('#m5')){if(NET.enabled)netLeave(false);stopNetDirectory()}show('m1')});
$('#bSkin').onclick=()=>{show('m2');grid()};$('#bCfg').onclick=()=>show('m3');$('#bOnline').onclick=()=>{show('m5');startNetDirectory().catch(e=>netStatus(e.message,'net-wait'))};
$('#bLoad').onclick=()=>{if(!inited)init();show('m4');enterPreview();renderLoadout()};
$('#netHost').addEventListener('click',()=>createOnlineRoom().catch(e=>{console.error(e);netStatus(e.message,'net-wait')}));$('#netJoin').addEventListener('click',()=>joinOnlineRoom().catch(e=>{console.error(e);netStatus(e.message,'net-wait')}));$('#netRefresh').addEventListener('click',refreshNetDirectory);$('#netStart').addEventListener('click',()=>startOnlineRoundHost().catch(e=>console.error(e)));$('#netLeave').addEventListener('click',()=>netLeave(true));$('#netCopy').addEventListener('click',async()=>{const code=NET.roomId||$('#netRoomCode').textContent;try{if(navigator.clipboard&&window.isSecureContext)await navigator.clipboard.writeText(code);else{const t=document.createElement('textarea');t.value=code;document.body.append(t);t.select();document.execCommand('copy');t.remove()}$('#netCopy').textContent='COPIADO!';setTimeout(()=>$('#netCopy').textContent='COPIAR',1400)}catch(e){netStatus('Não foi possível copiar automaticamente. Código: '+code,'net-wait')}});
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
let startingGame=false;
$('#bPlay').onclick=async()=>{const b=$('#bPlay');if(startingGame)return;startingGame=true;b.disabled=true;b.textContent='PREPARANDO PARTIDA...';try{
 if(!inited)init();if(AC&&AC.state==='suspended')await AC.resume();
 if(!AC){AC=new(window.AudioContext||window.webkitAudioContext)();NB=AC.createBuffer(1,AC.sampleRate,AC.sampleRate);const d=NB.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1}
 try{await enterAppFullscreen()}catch(e){console.warn('Não foi possível ativar tela cheia ao iniciar:',e)}
 if(!WS[0]||WS[0].id!==cfg.ld.p.id||WS[1].id!==cfg.ld.s.id||JSON.stringify(WS[0].sel)!==JSON.stringify(cfg.ld.p.att)||JSON.stringify(WS[1].sel)!==JSON.stringify(cfg.ld.s.att)||WS[0].skin!==cfg.skin){await equipAll();WS.forEach(w=>w.skin=cfg.skin)}
 await beginMatch();b.textContent='CONTINUAR';
 }catch(e){run=false;ui.hidden=true;menu.hidden=false;show('m1');b.textContent='ERRO AO INICIAR';console.error('Falha ao iniciar partida:',e);feed('Não foi possível iniciar: '+(e&&e.message||e))}
 finally{startingGame=false;b.disabled=false}
};
function returnToMainMenu(){if(NET.enabled||NET.peer)netLeave(false);run=false;resetHeldInputs();if(previewActive)leavePreview();clearMortarSystems();Pl.act=null;$('#roundEnd').hidden=true;$('#deathScreen').hidden=true;$('#deathActions').hidden=true;menu.hidden=false;ui.hidden=true;show('m1');syncScreenBtn();$('#bPlay').textContent='JOGAR';if(document.exitPointerLock)document.exitPointerLock()}
let roundTransitionBusy=false;
$('#bRematch').addEventListener('click',async e=>{e.preventDefault();e.stopPropagation();if(roundTransitionBusy||NET.enabled&&NET.role!=='host')return;roundTransitionBusy=true;const b=$('#bRematch');b.disabled=true;b.textContent='INICIANDO...';try{resetHeldInputs();if(NET.enabled&&NET.role==='host')await startOnlineRoundHost();else await beginMatch()}catch(err){console.error('Falha ao iniciar nova partida:',err);$('#roundEnd').hidden=false;b.textContent='TENTAR NOVAMENTE'}finally{roundTransitionBusy=false;if(run){b.disabled=false;b.textContent='NOVA PARTIDA'}else if(NET.enabled&&NET.role==='host'){b.disabled=false;b.textContent='TENTAR NOVAMENTE'}}});
$('#bMenu').addEventListener('click',e=>{e.preventDefault();e.stopPropagation();if(roundTransitionBusy)return;returnToMainMenu()});
