/* TZ ENGINE - carrega modelos/animacoes do TaCZ (Bedrock) no three.js r128 */
(()=>{const T=THREE,F=16,D=Math.PI/180,TL=new T.TextureLoader(),TC={},SL={};
TZ.tex=u=>TC[u]||(TC[u]=(t=>{t.magFilter=t.minFilter=T.NearestFilter;t.generateMipmaps=false;return t})(TL.load(u)));
TZ.load=id=>TZ.g[id]?Promise.resolve(TZ.g[id]):SL[id]||(SL[id]=new Promise((ok,no)=>{const s=document.createElement('script');s.src='tz/g/'+id+'.js';s.onload=()=>ok(TZ.g[id]);s.onerror=no;document.head.append(s)}));
function cubeGeo(c,tw,th){
 const[w,h,d]=c.s,n=c.i||0,g=new T.BoxGeometry(w+2*n,h+2*n,d+2*n),u=c.u;
 const keys=['east','west','up','down','south','north'];
 const[U,V]=Array.isArray(u)?u:[0,0];
 const R=Array.isArray(u)
  ?[[U,V+d,d,h],[U+d+w,V+d,d,h],[U+d,V,w,d],[U+d+w,V,w,d],[U+2*d+w,V+d,w,h],[U+d,V+d,w,h]]
  :keys.map(k=>{const f=u&&u[k];return f&&Array.isArray(f.uv)&&Array.isArray(f.uv_size)?[...f.uv,...f.uv_size]:null});
 const uv=g.attributes.uv,valid=[];
 R.forEach((r,i)=>{
  if(!r)return;
  const a=r[0]/tw,b=(r[0]+r[2])/tw,e=1-r[1]/th,z=1-(r[1]+r[3])/th;
  uv.setXY(i*4,a,e);uv.setXY(i*4+1,b,e);uv.setXY(i*4+2,a,z);uv.setXY(i*4+3,b,z);
  valid.push(i);
 });
 /*
  * Bedrock/Blockbench omite faces que não fazem parte da malha.
  * Antes, faces ausentes recebiam UV [0,0,0,0], amostrando o pixel
  * superior esquerdo da textura (frequentemente preto/opaco). Isso
  * criava faces falsas em milhares de cubos e fechava as lentes.
  * Agora somente os triângulos das faces que realmente têm UV são mantidos.
  */
 if(!Array.isArray(u)){
  const src=g.index.array,indices=[];
  for(const face of valid){const begin=face*6;for(let j=begin;j<begin+6;j++)indices.push(src[j]);}
  g.setIndex(indices);g.clearGroups();if(indices.length)g.addGroup(0,indices.length,0);
 }
 return g;
}
function merge(gs){let n=0,ni=0;gs.forEach(g=>{n+=g.attributes.position.count;ni+=g.index.count});const P=new Float32Array(n*3),N=new Float32Array(n*3),U=new Float32Array(n*2),I=new Uint32Array(ni);let o=0,io=0;
 gs.forEach(g=>{P.set(g.attributes.position.array,o*3);N.set(g.attributes.normal.array,o*3);U.set(g.attributes.uv.array,o*2);g.index.array.forEach((v,k)=>I[io+k]=v+o);o+=g.attributes.position.count;io+=g.index.count;g.dispose()});
 const m=new T.BufferGeometry();m.setAttribute('position',new T.BufferAttribute(P,3));m.setAttribute('normal',new T.BufferAttribute(N,3));m.setAttribute('uv',new T.BufferAttribute(U,2));m.setIndex(new T.BufferAttribute(I,1));return m}
const QA=new T.Quaternion(),EA=new T.Euler();
const eul=(r,o)=>o.set(-r[0]*D,-r[1]*D,r[2]*D,'ZYX');
TZ.build=(G,tex)=>{const mat=new T.MeshLambertMaterial({map:TZ.tex(tex),alphaTest:.015,transparent:true,depthWrite:true,side:T.DoubleSide}),root=new T.Group(),B={},P={};
 G.b.forEach(b=>{const g=new T.Group();g.name=b.n;P[b.n]=b.v;B[b.n]=g;g.userData={b,rp:new T.Vector3(),rq:new T.Quaternion()}});
 G.b.forEach(b=>{const g=B[b.n],pp=b.p&&P[b.p]||[0,0,0],v=b.v;g.position.set(-(v[0]-pp[0])/F,(v[1]-pp[1])/F,(v[2]-pp[2])/F);g.rotation.order='ZYX';if(b.r)eul(b.r,g.rotation);g.userData.rp.copy(g.position);g.userData.rq.copy(g.quaternion);(b.p&&B[b.p]||root).add(g);
  if(b.c){const gs=b.c.map(c=>{const g=cubeGeo(c,G.w,G.h),o=c.o,s=c.s,pv=c.v||[o[0]+s[0]/2,o[1]+s[1]/2,o[2]+s[2]/2],m=new T.Matrix4().makeTranslation(-pv[0]+v[0],pv[1]-v[1],pv[2]-v[2]),r=new T.Matrix4();
   if(c.r)r.makeRotationFromEuler(eul(c.r,new T.Euler()));const cc=[-(o[0]+s[0]/2)+pv[0],o[1]+s[1]/2-pv[1],o[2]+s[2]/2-pv[2]];
   g.translate(cc[0],cc[1],cc[2]);g.applyMatrix4(r);g.applyMatrix4(m);g.scale(1/F,1/F,1/F);return g});
   const me=new T.Mesh(merge(gs),mat);g.add(me)}});
 return{root,bones:B}};
/* --- animacao: amostragem segura e duracao inferida --- */
const vec=v=>Array.isArray(v)?v.map(x=>+x||0):typeof v=='number'?[v,v,v]:[0,0,0];
function animLen(a){let L=Number(a&&a.animation_length)||0;for(const ch of Object.values(a&&a.bones||{}))for(const kf of Object.values(ch||{})){const src=typeof kf=='object'&&!Array.isArray(kf)&&!('post'in kf)&&!('pre'in kf)?kf:{0:kf};for(const t of Object.keys(src))L=Math.max(L,Number(t)||0)}return L}
function chans(a){if(a._c)return a._c;const C={};for(const[bn,ch]of Object.entries(a.bones||{}))for(const[k,kf]of Object.entries(ch||{})){
 const src=typeof kf=='object'&&!Array.isArray(kf)&&!('post'in kf)&&!('pre'in kf)?kf:{0:kf};const ks=Object.entries(src).map(([t,v])=>({t:+t,v:vec(v&&v.post!==undefined?v.post:v&&v.pre!==undefined?v.pre:v),c:v&&v.lerp_mode=='catmullrom'})).filter(x=>Number.isFinite(x.t)).sort((x,y)=>x.t-y.t);if(ks.length)(C[bn]=C[bn]||{})[k]=ks}return a._c=C}
function samp(ks,t){const n=ks.length;if(!n)return[0,0,0];if(t<=ks[0].t)return ks[0].v;if(t>=ks[n-1].t)return ks[n-1].v;let i=0;while(i<n-2&&ks[i+1].t<t)i++;const a=ks[i],b=ks[i+1],u=(t-a.t)/(b.t-a.t||1);
 if(a.c&&b.c){const p0=ks[Math.max(i-1,0)].v,p3=ks[Math.min(i+2,n-1)].v,u2=u*u,u3=u2*u;return a.v.map((_,j)=>.5*((2*a.v[j])+(-p0[j]+b.v[j])*u+(2*p0[j]-5*a.v[j]+4*b.v[j]-p3[j])*u2+(-p0[j]+3*a.v[j]-3*b.v[j]+p3[j])*u3))}
 return a.v.map((x,j)=>x+(b.v[j]-x)*u)}
TZ.Rig=class{constructor(G,tex,an){Object.assign(this,TZ.build(G,tex));this.an=an||{};this.hide=new Set();this.cur=null;this.t=0;this.onSnd=null;this.lastPose=null}
 len(n){const a=this.an[n];return a?animLen(a):0}
 snapshot(){const o={};for(const[n,b]of Object.entries(this.bones))o[n]={p:b.position.clone(),q:b.quaternion.clone(),s:b.scale.clone()};return o}
 play(n,loop){const a=this.an[n];if(!a){this.cur=null;return 0}const L=animLen(a);this.cur={a,n,t:0,L,loop:loop||(a.loop===true),from:this.lastPose||this.snapshot(),fade:0};return L}
 apply(a,t){const C=chans(a);for(const[bn,ch]of Object.entries(C)){const b=this.bones[bn];if(!b)continue;const u=b.userData;
  if(ch.position){const v=samp(ch.position,t);b.position.set(u.rp.x-v[0]/F,u.rp.y+v[1]/F,u.rp.z+v[2]/F)}
  if(ch.rotation){const v=samp(ch.rotation,t);b.quaternion.copy(u.rq).multiply(QA.setFromEuler(EA.set(-v[0]*D,-v[1]*D,v[2]*D,'ZYX')))}
  if(ch.scale){const v=samp(ch.scale,t);b.scale.set(v[0],v[1],v[2]);if(!v[0]&&!v[1]&&!v[2])b.visible=false}}}
 update(dt){for(const b of Object.values(this.bones)){const u=b.userData;b.position.copy(u.rp);b.quaternion.copy(u.rq);b.scale.set(1,1,1);b.visible=!this.hide.has(b.name)}
  const si=this.an.static_idle;if(si)this.apply(si,0);const c=this.cur;
  if(c){const prev=c.t;c.t+=Math.max(0,dt);const L=c.L;
   if(c.a.sound_effects)for(const[k,e]of Object.entries(c.a.sound_effects)){const tt=+k;if((tt>prev&&tt<=c.t)||(prev===0&&tt===0&&!c.s0)){this.onSnd&&(Array.isArray(e)?e:[e]).forEach(x=>this.onSnd(x.effect))}}c.s0=1;
   if(L>0){if(c.t>=L&&!c.loop){this.apply(c.a,L);this.cur=null;if(this.done)this.done(c.n)}else{if(c.t>=L)c.t%=L;this.apply(c.a,c.t)}}
   else{this.apply(c.a,0);this.cur=null;if(this.done)this.done(c.n)}
   if(c.from&&c.fade<.12){c.fade=Math.min(.12,c.fade+Math.max(0,dt));const a=1-Math.pow(1-c.fade/.12,2);for(const[n,b]of Object.entries(this.bones)){const f=c.from[n];if(!f)continue;b.position.lerpVectors(f.p,b.position,a);b.quaternion.slerpQuaternions(f.q,b.quaternion,a);b.scale.lerpVectors(f.s,b.scale,a)}}
  }
  this.lastPose=this.snapshot();
 }
 pos(n,l){const b=this.bones[n];if(!b)return null;this.root.updateMatrixWorld(true);const v=new T.Vector3();b.getWorldPosition(v);return l?this.root.worldToLocal(v):v}};
/* --- montagem: anexos, mira, maos --- */
const SLOT={scope:'scope_pos',muzzle:'muzzle_pos',grip:'grip_pos',laser:'laser_pos',stock:'stock_pos'};
/* Extrai o encaixe original de cada arma. Não há offsets globais: cada
   arquivo tz/g/<arma>.js fornece seus pivôs, ossos-pais e cubo de referência. */
TZ.handPose=(id,name,side)=>{
 const geo=TZ.g[id]&&TZ.g[id].geo,gb=geo&&geo.b&&geo.b.find(x=>x.n===name);
 if(!gb||!Array.isArray(gb.v))return null;
 const c=gb.c&&gb.c[0],size=c&&Array.isArray(c.s)&&c.s.length===3?c.s.slice():[4,12,4];
 /* Compatibilidade com modelos antigos sem cubo de referência (M870):
    reutiliza o mesmo recuo lateral que existia no montador original. */
 const v=gb.v,o=c&&Array.isArray(c.o)&&c.o.length===3?c.o:[v[0]+(side?4:-8),v[1],v[2]-2];
 const offset=[(v[0]-(o[0]+size[0]/2))/F,(o[1]+size[1]/2-v[1])/F,(o[2]+size[2]/2-v[2])/F];
 if(!offset.every(Number.isFinite)||!size.every(x=>Number.isFinite(x)&&x>0))return null;
 return{weapon:id,anchor:name,parent:gb.p||null,pivot:v.slice(),origin:o.slice(),size,offset,fallback:!c};
};
TZ.mount=(rig,id,sel,armMk)=>{const m=TZ.idx[id],h=rig.hide;['mag_extended_1','mag_extended_2','mag_extended_3','extend_magazine','additional_magazine','oem_stock_light','oem_stock_heavy'].forEach(n=>h.add(n));
 if(rig.bones.oem_stock_tactical===undefined&&rig.bones.oem_stock_light)h.delete('oem_stock_light');
 /* Variantes de carregador: munições especiais não devem trocar o modelo do carregador. */
 const magMatch=(sel.extended_mag||'').match(/(?:extended_mag)_([1-3])$/);
 if(magMatch){const k=magMatch[1];['mag_extended_'+k,'extend_magazine'].forEach(n=>{if(rig.bones[n])h.delete(n)});if(rig.bones['mag_extended_'+k])h.add('mag_standard')}
 /* Coronha é uma peça animada do próprio modelo TaCZ, não um anexo externo. */
 if(sel.stock){const stock=TZ.att[sel.stock],bn=stock&&stock.adapter;if(bn&&rig.bones[bn]){['oem_stock_light','oem_stock_heavy','oem_stock_tactical','stock_tac','ar_stock_adapter'].forEach(n=>{if(rig.bones[n])h.add(n)});h.delete(bn)}}
 if(!sel.scope)['mount','rail','rail2'].forEach(n=>h.add(n));
 rig.atts={};for(const[t,bn]of Object.entries(SLOT)){const a=TZ.att[sel[t]];if(!a||!a.g||!rig.bones[bn])continue;const r=TZ.build(a.g,a.x);
  /*
   * TaCZ guarda os planos de retículo em ossos division/divisions separados,
   * normalmente muito afastados do corpo da luneta (Z negativo e placas
   * enormes). Eles são projeções para o renderizador de óptica do mod, não
   * peças físicas do acessório. Como este jogo usa uma única câmera 3D,
   * desenhá-los no modelo cobre a tela e estraga o enquadramento do loadout.
   * O retículo de jogo é apresentado pela HUD; escondemos esses grupos só
   * na instância do acessório, preservando corpo, lentes e demais peças.
   */
  if(t==='scope')for(const[name,bone]of Object.entries(r.bones))if(/^(?:divisions?|division[_-]?\d+)$/i.test(name))bone.visible=false;
  rig.bones[bn].add(r.root);rig.atts[t]=r}
 rig.update(0);const L=n=>rig.pos(n,1);rig.idle=L('idle_view')||new T.Vector3(-.15,.75,.9);rig.iron=L('iron_view')||rig.idle.clone();
 const sc=rig.atts.scope;if(sc){const b=sc.bones.scope_view||sc.bones.ocular_ring||sc.bones.views;if(b){rig.root.updateMatrixWorld(true);const v=new T.Vector3();b.getWorldPosition(v);rig.iron=rig.root.worldToLocal(v)}}
 rig.flash=L('muzzle_flash')||L('muzzle_pos');rig.shell=L('shell');rig.laserP=L('laser_pos');
 if(sel.muzzle&&TZ.att[sel.muzzle]&&rig.bones.muzzle_flash){const o=TZ.att[sel.muzzle].muzzle_flash_offset;if(o)rig.flash.z-=o/F}
 if(!armMk)['lefthand_pos','righthand_pos'].forEach(n=>h.add(n));
 if(armMk)['lefthand_pos','righthand_pos'].forEach((n,i)=>{
  const b=rig.bones[n];if(!b)return;
  /* TaCZ ignora o cubo-placeholder: desenha o braço do jogador (modelo vanilla) na origem do osso. */
  b.children.forEach(child=>{if(child.isMesh)child.visible=false});
  const arm=armMk(i);if(arm){arm.userData.arm=1;b.add(arm)}
 });
 return rig};

/* --- braço em 1ª pessoa, igual ao TaCZ (PlayerRenderer.renderLeft/RightHand com Rz180 no osso) ---
   Coordenadas do modelo vanilla usadas direto no espaço local do osso (x,y,z em px/16). Ombro na origem, mão em +y. */
TZ.vcube=(x,y,z,w,h,d,gr,u,v)=>{const x2=x+w+gr,y2=y+h+gr,z2=z+d+gr;x-=gr;y-=gr;z-=gr;
 const V=[[x,y,z],[x2,y,z],[x2,y2,z],[x,y2,z],[x,y,z2],[x2,y,z2],[x2,y2,z2],[x,y2,z2]];
 const f4=u,f5=u+d,f6=u+d+w,f7=u+d+w+w,f8=u+d+w+d,f9=u+d+w+d+w,f10=v,f11=v+d,f12=v+d+h;
 const P=[[[V[5],V[4],V[0],V[1]],f5,f10,f6,f11,[0,-1,0]],[[V[2],V[3],V[7],V[6]],f6,f11,f7,f10,[0,1,0]],[[V[0],V[4],V[7],V[3]],f4,f11,f5,f12,[-1,0,0]],[[V[1],V[0],V[3],V[2]],f5,f11,f6,f12,[0,0,-1]],[[V[5],V[1],V[2],V[6]],f6,f11,f8,f12,[1,0,0]],[[V[4],V[5],V[6],V[7]],f8,f11,f9,f12,[0,0,1]]];
 const pos=[],nor=[],uvs=[],idx=[];
 P.forEach(([vs,u1,v1,u2,v2,n])=>{const base=pos.length/3,uv=[[u2,v1],[u1,v1],[u1,v2],[u2,v2]];
  vs.forEach((p,k)=>{pos.push(p[0]/16,p[1]/16,p[2]/16);nor.push(n[0],n[1],n[2]);uvs.push(uv[k][0]/64,1-uv[k][1]/64)});
  const A=vs[0],B=vs[1],C=vs[2],ab=[B[0]-A[0],B[1]-A[1],B[2]-A[2]],ac=[C[0]-A[0],C[1]-A[1],C[2]-A[2]],cr=[ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]];
  if(cr[0]*n[0]+cr[1]*n[1]+cr[2]*n[2]>=0)idx.push(base,base+1,base+2,base,base+2,base+3);else idx.push(base,base+2,base+1,base,base+3,base+2)});
 const g3=new T.BufferGeometry();g3.setAttribute('position',new T.Float32BufferAttribute(pos,3));g3.setAttribute('normal',new T.Float32BufferAttribute(nor,3));g3.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));g3.setIndex(idx);return g3};
TZ.makeArm=(sk,side)=>{const slim=!!(sk&&sk.s&&sk.s.slim),w=slim?3:4,right=!!side,g=new T.Group(),
  ox=right?(slim?-2:-3):-1,u=right?[40,16,40,32]:[32,48,48,48];
 g.position.set((right?-5:5)/16,2/16,0);g.rotation.z=right?.1:-.1;
 g.add(new T.Mesh(TZ.vcube(ox,-2,-2,w,12,4,0,u[0],u[1]),sk.m),new T.Mesh(TZ.vcube(ox,-2,-2,w,12,4,.25,u[2],u[3]),sk.m2));return g};
/* --- stats com anexos --- */
TZ.stats=(id,sel)=>{const m=TZ.idx[id],s=m.st,b=s.bullet||{},x=b.extra_damage||{},o={id,name:m.name,type:m.type,rpm:s.rpm||600,mag:s.ammo_amount||30,dmg:b.damage||5,hs:x.head_shot_multiplier||1.5,ai:x.armor_ignore||0,adj:x.damage_adjust||[],speed:(b.speed||200)*1.2,grav:b.gravity||.05,pierce:b.pierce||1,pellets:b.bullet_amount||1,
  bolt:s.bolt||'closed_bolt',modes:s.fire_mode||['semi'],rl:s.reload||{},draw:s.draw_time||.4,away:s.put_away_time||.4,aim:s.aim_time||.25,w:s.weight||3,mv:s.movement_speed||{},burst:s.burst_data,boltT:s.bolt_action_time||.9,
  rec:s.recoil||{},rp:1,ry:1,inac:Object.assign({stand:3,move:5,sneak:2,aim:.2},s.inaccuracy),zoom:[m.zoom||1.2],silenced:false,expl:b.explosion&&b.explosion.explode?b.explosion:null,life:b.life||1.5};
 const exm=s.extended_mag_ammo_amount;
 for(const[t,a]of Object.entries(sel||{})){const A=TZ.att[a];if(!A)continue;const d=A.d||{};o.w+=d.weight||0;if(d.ads&&d.ads.addend)o.aim+=d.ads.addend*2;
  const ai=d.aim_inaccuracy;if(ai){if(ai.multiplier)o.inac.aim*=ai.multiplier;if(ai.addend)o.inac.aim+=ai.addend}
  const oi=d.other_inaccuracy||d.inaccuracy;if(oi&&oi.multiplier){o.inac.stand*=oi.multiplier;o.inac.move*=oi.multiplier}
  if(d.recoil){if(d.recoil.pitch&&d.recoil.pitch.multiplier)o.rp*=d.recoil.pitch.multiplier;if(d.recoil.yaw&&d.recoil.yaw.multiplier)o.ry*=d.recoil.yaw.multiplier}
  if(d.silence){o.silenced=true}if(t=='extended_mag'&&exm){const mm=a.match(/extended_mag_([1-3])$/);if(mm)o.mag=exm[+mm[1]-1]||o.mag}
  if(t=='scope'&&A.zoom)o.zoom=A.zoom.filter(z=>Number.isFinite(z)&&z>=1);if(t=='scope'&&A.scope===false&&A.zoom)o.zoom=[A.zoom[0]]}
 if(!o.zoom.length)o.zoom=[1.2];o.dmgAt=d=>{let v=o.dmg;for(const a of o.adj){v=a.damage;if(a.distance=='infinite'||d<=a.distance)break}return v};
 const pk=(arr,k)=>Math.max(0,...(arr||[]).map(p=>Math.abs((p.value||[0])[k==1?0:p.value.length-1])));o.rpk=pk(o.rec.pitch,1)||1;o.rpy=Math.max(.2,...(o.rec.yaw||[]).flatMap(p=>(p.value||[0]).map(Math.abs)));return o};
/* --- audio --- */
TZ.buf={};TZ.snd=async(id,ac)=>{const g=TZ.g[id];if(!g||g._s)return;g._s=1;for(const[k,u]of Object.entries(g.snd)){try{const b=atob(u.split(',')[1]),a=new Uint8Array(b.length);for(let i=0;i<b.length;i++)a[i]=b.charCodeAt(i);TZ.buf[k]=await new Promise((ok,no)=>ac.decodeAudioData(a.buffer,ok,no))}catch(e){}}};
TZ.play=(ac,n,vol=1,rate=1)=>{const b=TZ.buf[(n||'').split(':').pop()];if(!b||!ac)return 0;const s=ac.createBufferSource(),g=ac.createGain();s.buffer=b;s.playbackRate.value=rate;g.gain.value=vol;s.connect(g);g.connect(ac.destination);s.start();return 1}})();
