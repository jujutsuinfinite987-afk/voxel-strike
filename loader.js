/* Tela de carregamento: baixa tudo uma vez para o cache (offline) */
(function(){
const $=s=>document.querySelector(s),bar=$('#ldBar'),txt=$('#ldTxt'),box=$('#loading'),btns=$('#ldBtns');
window.__loaded=false;
const MB=n=>(n/1048576).toFixed(1)+' MB';
function done(){window.__loaded=true;box.style.opacity=0;setTimeout(()=>box.hidden=true,400)}
async function run(){
 btns.hidden=true;
 if(!('serviceWorker' in navigator)||!window.caches||!/^https?:$/.test(location.protocol)){
  txt.textContent='Modo offline precisa de http(s) (hospedagem ou servidor local).';return prepare()}
 try{
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(!sessionStorage.getItem('vsr')){sessionStorage.setItem('vsr','1');location.reload()}});const reg=await navigator.serviceWorker.register('sw.js');await navigator.serviceWorker.ready;
  const ver=(await import_assets()),CN='voxel-strike-'+ver.v,c=await caches.open(CN);
  const list=ver.list.concat([[ver.three,2000000]]);
  let total=0,got=0,fail=[];list.forEach(a=>total+=a[1]);
  const upd=()=>{bar.style.width=Math.min(100,got/total*100)+'%';txt.textContent='Carregando recursos... '+Math.round(Math.min(100,got/total*100))+'%  ('+MB(got)+' / '+MB(total)+')'};
  upd();let i=0;
  const one=async a=>{const u=a[0];if(await c.match(u,{ignoreSearch:true})){got+=a[1];upd();return}
   for(let t=0;t<3;t++){try{const r=await fetch(u,u.startsWith('http')?{mode:'cors'}:{cache:'reload'});if(!r.ok)throw 0;await c.put(u,r.clone());await r.arrayBuffer();got+=a[1];upd();return}catch(e){await new Promise(k=>setTimeout(k,500))}}
   fail.push(u);got+=a[1];upd()};
  await Promise.all(Array.from({length:6},async()=>{while(i<list.length)await one(list[i++])}));
  if(fail.length){txt.textContent='Falhou: '+fail.length+' arquivo(s). Verifique a internet.';btns.hidden=false;return}
  txt.textContent='Arquivos salvos!';bar.style.width='100%';await prepare()
 }catch(e){txt.textContent='Erro no cache: '+(e&&e.message||e);btns.hidden=false}
}
function import_assets(){return new Promise((ok,no)=>{if(self.ASSETS)return ok({v:self.ASSETS_VER,list:self.ASSETS,three:self.THREE_URL});no('assets.js ausente')})}
async function prepare(){
 try{
  const ids=Object.keys(TZ.idx),tot=ids.length+SKINS_DB.length+5;let n=0;const step=m=>{n++;bar.style.width=Math.min(100,n/tot*100)+'%';txt.textContent=m+'  ('+Math.round(Math.min(100,n/tot*100))+'%)'};
  bar.style.width='0%';
  let k=0;await Promise.all(Array.from({length:4},async()=>{while(k<ids.length){const id=ids[k++];try{await TZ.load(id)}catch(e){}step('Carregando armas '+Math.min(k,ids.length)+'/'+ids.length)}}));
  for(const sk of SKINS_DB){try{await getSkin(sk)}catch(e){}step('Carregando skins')}
  step('Iniciando motor 3D');if(!inited)init();
  step('Carregando partículas oficiais');try{await loadOfficialExplosionAssets()}catch(e){console.warn('Partículas oficiais indisponíveis:',e)}
  AC=new(window.AudioContext||window.webkitAudioContext)();NB=AC.createBuffer(1,AC.sampleRate,AC.sampleRate);{const d=NB.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1}
  step('Preparando suas armas');await equipAll();WS.forEach(w=>w.skin=cfg.skin);
  step('Criando soldados');await makeBots();const q=spawnPos(bots,0);Pl.x=q[0];Pl.z=q[1];Pl.y=hgt(q[0],q[1]);Pl.vy=0;Pl.hp=100;Pl.ar=50;
  step('Pronto!');bar.style.width='100%';
 }catch(e){console.error(e);txt.textContent='Pronto (carregamento parcial).'}
 setTimeout(done,400)}
$('#ldRetry').onclick=run;$('#ldSkip').onclick=done;
run();
})();
