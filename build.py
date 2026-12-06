import json,re,glob,os,base64,subprocess,sys
R='/home/claude/jar/assets/tacz/custom/tacz_default_gun/';A=R+'assets/tacz/';D=R+'data/tacz/';O='/home/claude/game/voxel-strike/tz/'
def J(p):
    s=open(p,encoding='utf-8-sig').read();o=[];i=0;q=False
    while i<len(s):
        c=s[i]
        if q:
            o.append(c)
            if c=='\\':o.append(s[i+1]);i+=1
            elif c=='"':q=False
        elif c=='"':q=True;o.append(c)
        elif s.startswith('//',i):
            while i<len(s) and s[i]!='\n':i+=1
            continue
        elif s.startswith('/*',i):i=s.index('*/',i)+1
        else:o.append(c)
        i+=1
    return json.loads(re.sub(r',(\s*[}\]])',r'\1',''.join(o)))
def rnd(o):
    if isinstance(o,float):return round(o,3)
    if isinstance(o,list):return [rnd(x) for x in o]
    if isinstance(o,dict):return {k:rnd(v) for k,v in o.items()}
    return o
dump=lambda o:json.dumps(rnd(o),separators=(',',':'),ensure_ascii=False)
b64=lambda p:'data:image/png;base64,'+base64.b64encode(open(p,'rb').read()).decode()
SC={}
def snd(name):
    f=A+'tacz_sounds/'+name.split(':')[-1]+'.ogg'
    if not os.path.exists(f):return None
    if f not in SC:
        r=subprocess.run(['ffmpeg','-v','quiet','-i',f,'-ac','1','-ar','32000','-b:a','40k','-f','mp3','-'],capture_output=True).stdout
        SC[f]='data:audio/mpeg;base64,'+base64.b64encode(r).decode()
    return SC[f]
def geo(path):
    g=J(path)['minecraft:geometry'][0];ds=g['description']
    bs=[]
    for b in g['bones']:
        o={'n':b['name'],'p':b.get('parent'),'v':b['pivot']}
        if b.get('rotation'):o['r']=b['rotation']
        cs=[]
        for c in b.get('cubes',[]):
            k={'o':c['origin'],'s':c['size']}
            for a,z in(('pivot','v'),('rotation','r'),('inflate','i'),('uv','u')):
                if c.get(a) not in(None,0,[0,0,0]):k[z]=c[a]
            if c.get('mirror'):k['m']=1
            cs.append(k)
        if cs:o['c']=cs
        bs.append(o)
    return {'w':ds['texture_width'],'h':ds['texture_height'],'b':bs}
# tags
TAG={}
for f in glob.glob(D+'tacz_tags/attachments/*.json'):TAG[os.path.basename(f)[:-5]]=(lambda v:v['values'] if isinstance(v,dict) else v)(J(f))
def res(vals,seen=()):
    out=[]
    for v in vals:
        v=v['id'] if isinstance(v,dict) else v
        if v.startswith('#'):
            t=v[1:].split(':')[-1]
            if t in TAG and t not in seen:out+=res(TAG[t],seen+(t,))
        else:out.append(v.split(':')[-1])
    return out
lang={}
for f in glob.glob(R+'assets/tacz/lang/en_us.json'):lang=J(f)
# attachments
att={};ATT_IDS={}
for f in sorted(glob.glob(D+'index/attachments/*.json')):
    n=os.path.basename(f)[:-5];ix=J(f);ty=ix['type']
    if ty not in('scope','muzzle','grip','laser','stock','extended_mag'):continue
    dp=D+'data/attachments/%s_data.json'%n
    dat=J(dp) if os.path.exists(dp) else {}
    e={'t':ty,'name':lang.get('item.tacz.attachment.'+n,lang.get('tacz.attachment.%s.name'%n,n)),'d':dat}
    ds=A+'display/attachments/%s_display.json'%n
    if os.path.exists(ds):
        d=J(ds)
        for k in('zoom','views','views_fov','scope','sight','fov','laser','muzzle_flash_offset','adapter'):
            if k in d:e[k]=d[k]
        gp=A+'geo_models/'+d.get('model','x:x').split(':')[-1]+'.json';tp=A+'textures/'+d.get('texture','x:x').split(':')[-1]+'.png'
        if os.path.exists(gp) and os.path.exists(tp) and ty!='stock' and ty!='extended_mag':e['g']=geo(gp);e['x']=b64(tp)
    att[n]=e
open(O+'att.js','w').write('TZ.att='+dump(att)+';')
# guns
idx={};KEEP=re.compile(r'^(static_idle|idle|draw|put_away|shoot|bolt|reload_(tactical|empty|intro|loop|end|intro_empty)|inspect(_empty)?)$')
for p in sorted(glob.glob(A+'display/guns/*_display.json')):
    gid=os.path.basename(p)[:-13]
    try:
        d=J(p);dt=J(D+'data/guns/%s_data.json'%gid);ix=J(D+'index/guns/%s.json'%gid)
        gp=A+'geo_models/'+d['model'].split(':')[-1]+'.json';tp=A+'textures/'+d['texture'].split(':')[-1]+'.png'
        an=J(A+'animations/'+d['animation'].split(':')[-1]+'.animation.json')['animations']
        gg=geo(gp)
    except Exception as e:print('SKIP',gid,e);continue
    an={k:v for k,v in an.items() if KEEP.match(k)}
    sn={}
    names=set()
    for k,v in an.items():
        for t,e in (v.get('sound_effects') or {}).items():
            for x in (e if isinstance(e,list) else [e]):names.add(x['effect'])
    for k in('shoot','shoot_3p','silence','draw','put_away','inspect','dry_fire'):
        if k in d['sounds'] and isinstance(d['sounds'][k],str) and k!='shoot_3p':names.add(d['sounds'][k])
    for n in names:
        s=snd(n)
        if s:sn[n.split(':')[-1]]=s
    tg=[]
    tf=D+'tacz_tags/attachments/allow_attachments/%s.json'%gid
    allow=set(res((lambda v:v['values'] if isinstance(v,dict) else v)(J(tf)))) if os.path.exists(tf) else set()
    types=dt.get('allow_attachment_types',[])
    al={t:[a for a in att if att[a]['t']==t and (a in allow)] for t in types if t in('scope','muzzle','grip','laser','stock','extended_mag')}
    if 'extended_mag' in al: al['extended_mag']=[a for a in att if a.startswith('extended_mag') and a in allow] or [a for a in allow if 'extended_mag' in a]
    keys=('ammo','ammo_amount','extended_mag_ammo_amount','rpm','bullet','bolt','fire_mode','reload','draw_time','put_away_time','aim_time','weight','movement_speed','recoil','inaccuracy','burst_data','melee','sprint_time','bolt_action_time')
    st={k:dt[k] for k in keys if k in dt}
    meta={'id':gid,'name':lang.get('tacz.gun.%s.name'%gid,gid),'type':ix.get('type','rifle'),'st':st,'al':al,'zoom':d.get('iron_zoom',1.2),
          'shell':d.get('shell'),'tr':(d.get('ammo') or {}).get('tracer_color','#ffd080'),'snd':{k:(v if isinstance(v,str) else v.get('id')).split(':')[-1] for k,v in d['sounds'].items() if v}}
    idx[gid]=rnd(meta)
    open(O+'g/%s.js'%gid,'w').write('TZ.g[%s]=%s;'%(json.dumps(gid),dump({'geo':gg,'anim':an,'tex':b64(tp),'snd':sn})))
open(O+'index.js','w').write('window.TZ={g:{},att:{}};TZ.idx='+dump(idx)+';')
print(len(idx),'guns',len(att),'att')
