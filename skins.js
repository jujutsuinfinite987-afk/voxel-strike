/* ===== BANCO DE SKINS - VOXEL STRIKE =====
   Para adicionar uma skin: coloque o PNG na pasta /skins e acrescente uma linha abaixo.
   Aceita skins 64x64, 64x32 (antigas) e HD (128x128, 256x256, 512x512...).
   Campos:
     id    : identificador único
     name  : nome mostrado no menu
     src   : caminho do PNG (ex: 'skins/minha.png') ou data:URI base64. null = usa 'paint'
     slim  : true = braço fino (3px, modelo Alex)
     hd    : apenas informativo (a resolução é detectada sozinha)
     paint : cores usadas como alternativa se o PNG não carregar
             (abrindo o index.html direto por file://, o navegador bloqueia PNGs;
              use um servidor local OU o botão "+ SKIN" do menu, que sempre funciona)
*/
const SKINS_DB = [
  { id:'t',  name:'Terrorista',  src:'skins/terrorista.png', slim:false, hd:false,
    paint:{skin:'#c68a5e',hair:'#2b1b10',shirt:'#7a6a3a',pants:'#4a4033',shoe:'#222222',eye:'#223355',belt:'#222222'} },
  { id:'ct', name:'Counter',     src:'skins/counter.png',    slim:false, hd:false,
    paint:{skin:'#e0b08a',hair:'#4a2f1a',shirt:'#2e4a8a',pants:'#303a55',shoe:'#1a1a22',eye:'#335588',belt:'#222222',vest:'#3b3b44'} },
  { id:'hd', name:'Ranger HD',   src:'skins/ranger_hd.png',  slim:false, hd:true,
    paint:{skin:'#d9a37a',hair:'#1c1c1c',shirt:'#3f5f2f',pants:'#4b4b32',shoe:'#2a2118',eye:'#224422',belt:'#2a2118',vest:'#56653a'} },
  { id:'alex', name:'Rastro (slim)', src:null, slim:true, hd:false,
    paint:{skin:'#f0c8a0',hair:'#c0602a',shirt:'#2f8f6f',pants:'#3a3a5a',shoe:'#222222',eye:'#2a7a3a',belt:'#222222'} },
  { id:'de', name:'Soldado Cinza', src:null, slim:false, hd:false,
    paint:{skin:'#d9a37a',hair:'#3a2a1a',shirt:'#5a6256',pants:'#4a4d45',shoe:'#1a1a1a',eye:'#334455',belt:'#222222',vest:'#4a5047'} },
  { id:'uk', name:'Tommy', src:null, slim:false, hd:false,
    paint:{skin:'#e0b08a',hair:'#5a3a1a',shirt:'#6b6a3c',pants:'#5d5a38',shoe:'#2a2118',eye:'#335588',belt:'#4a3a22',vest:'#7a7242'} }
];
