# Gera assets.js (lista de arquivos para o cache offline). Rode de novo se adicionar/remover arquivos.
import os,json,time
R=os.path.dirname(os.path.abspath(__file__));L=[]
for d,dirs,fs in os.walk(R):
    dirs[:]=[x for x in dirs if not x.startswith('.') and x not in ('node_modules','__pycache__')]
    for f in fs:
        p=os.path.relpath(os.path.join(d,f),R).replace(os.sep,'/')
        if p in('sw.js','assets.js','build.py','gerar_assets.py','LEIAME.txt') or f.startswith('.'):continue
        L.append([p,os.path.getsize(os.path.join(d,f))])
L.sort()
open(os.path.join(R,'assets.js'),'w').write('self.ASSETS_VER="%d";self.ASSETS=%s;self.THREE_URL="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js";'%(time.time(),json.dumps(L,separators=(',',':'))))
print(len(L),'arquivos')
