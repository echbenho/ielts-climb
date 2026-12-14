import json, re, hashlib, os, sys, unicodedata
SCAN = sys.argv[1]; OUT = sys.argv[2]
LEVELS = [("nen-tang","1. IELTS NỀN TẢNG","Nền tảng","level1.json"),
          ("co-ban-trung-cap","2. IELTS CƠ BẢN VÀ TRUNG CẤP","Cơ bản & Trung cấp","level2.json"),
          ("chuyen-sau","3. IELTS CHUYÊN SÂU","Chuyên sâu","level3.json"),
          ("bo-tro","30 chủ điểm ngữ pháp quan trọng nhất cho gốc tiếng Anh và Tổng hợp 200 chủ đề từ vựng IELTS BAND 7+","Tài liệu bổ trợ","level4.json")]
VID={'.mp4','.webm','.mkv','.mov'}; AUD={'.mp3','.m4a','.wav'}
DOC={'.pdf','.docx','.doc','.png','.jpg','.jpeg','.xlsx'}
def fix(n): return n.replace('␠',' ')
def nkey(s): return [int(t) if t.isdigit() else t.lower() for t in re.split(r'(\d+)', s)]
def hid(s): return hashlib.md5(s.encode()).hexdigest()[:10]
def skill(name):
    u=name.upper()
    for k,v in [('READING','reading'),('LISTENING','listening'),('SPEAKING','speaking'),('WRITING','writing'),('TỪ VỰNG','vocab'),('NGỮ PHÁP','grammar'),('PHÁT ÂM','pronun')]:
        if k in u: return v
    return 'other'
def clean_title(t):
    t=t.strip().replace('／','/')
    t=re.sub(r'^(Lesson|Lession)\s*(\d+)\s*[_\-:]*\s*',r'Lesson \2: ',t,flags=re.I)
    t=t.replace('_ ',': ').replace(' _ ',': ')
    return t.rstrip(': ').strip()
def reorder(ls):
    def num(t):
        m=re.search(r'(\d+)',t); return int(m.group(1)) if m else 0
    les=[l for l in ls if re.match(r'(?i)lesson',l['title'])]
    tests=[l for l in ls if re.match(r'(?i)(mini|progress)\s*test',l['title'])]
    final=[l for l in ls if re.match(r'(?i)final',l['title'])]
    rest=[l for l in ls if l not in les and l not in tests and l not in final]
    if not les: return sorted(ls,key=lambda l:(l in final, nkey(l['title'])))
    les.sort(key=lambda l:num(l['title'])); tests.sort(key=lambda l:(('progress' in l['title'].lower()), num(l['title'])))
    out=[]; n=len(les); k=len(tests)
    pos={round((i+1)*n/(k+1)):t for i,t in enumerate(tests)} if k else {}
    slots={}
    for i,t in enumerate(tests): slots.setdefault(max(1,round((i+1)*n/(k+1))),[]).append(t)
    for i,l in enumerate(les,1):
        out.append(l); out+=slots.get(i,[])
    return out+sorted(rest,key=lambda l:nkey(l['title']))+final
levels=[]
for lid,folder,ltitle,fn in LEVELS:
    ents=json.load(open(os.path.join(SCAN,fn)))['entries']
    files=[(fix(e['name']),e.get('size',0)) for e in ents if e['type']=='file']
    dirs=set(fix(e['name']) for e in ents if e['type']=='dir')
    courses=sorted({d.split('/')[0] for d in dirs if '/' not in d}, key=nkey)
    lv={'id':lid,'title':ltitle,'folder':folder,'courses':[]}
    for c in courses:
        sub=[d for d in dirs if d.startswith(c+'/') and d.count('/')==1]
        base=c
        cfiles=[f for f in files if f[0].startswith(c+'/') and f[0].count('/')==1]
        if len(sub)==1 and not cfiles: base=sub[0]
        lessons=[]
        ldirs=sorted([d for d in dirs if d.startswith(base+'/') and d.count('/')==base.count('/')+1], key=nkey)
        for d in ldirs:
            fs=sorted([f for f in files if f[0].startswith(d+'/')], key=lambda x:nkey(x[0]))
            L={'id':hid(folder+'/'+d),'title':clean_title(d.split('/')[-1]),'dir':d,'videos':[],'audios':[],'docs':[]}
            for p,s in fs:
                ext=os.path.splitext(p)[1].lower(); rel=p[len(d)+1:]
                item={'name':rel,'size':s}
                (L['videos'] if ext in VID else L['audios'] if ext in AUD else L['docs'] if ext in DOC else L['docs']).append(item)
            lessons.append(L)
        for p,s in sorted([f for f in files if f[0].startswith(base+'/') and f[0].count('/')==base.count('/')+1], key=lambda x:nkey(x[0])):
            ext=os.path.splitext(p)[1].lower(); nm=p.split('/')[-1]
            stem=os.path.splitext(nm)[0]
            if stem=='*':
                L={'id':hid(folder+'/'+p),'title':'Toàn bộ ảnh','dir':base,'videos':[],'audios':[],'docs':[],'listDir':True}
            else:
                L={'id':hid(folder+'/'+p),'title':('Video '+stem) if ext in VID else stem.replace('_','"'),'dir':base,'videos':[],'audios':[],'docs':[]}
                (L['videos'] if ext in VID else L['audios'] if ext in AUD else L['docs']).append({'name':nm,'size':s})
            lessons.append(L)
        lessons=reorder(lessons)
        lv['courses'].append({'id':hid(folder+'/'+c),'title':(c.strip().title().replace('Ielts','IELTS') if c.isupper() else c.strip()).replace('Iii -','III -').replace('Ii -','II -').replace('Mãu','Mẫu'),'skill':skill(c),'lessons':lessons})
    levels.append(lv)
DV=os.path.join(SCAN,'drive-videos.json')
if os.path.exists(DV):
    dv=json.load(open(DV)); bys={}
    for f in dv: bys.setdefault(f['s'],[]).append(f)
    for lv in levels:
        for co in lv['courses']:
            for l in co['lessons']:
                for v in l['videos']:
                    cand=bys.get(v['size'],[]); b=os.path.basename(v['name'])
                    k=[x for x in cand if x['t']==b] or cand
                    if len(k)==1: v['drive']=k[0]['id']
json.dump({'root':'KHÓA HỌC IELTS PREP','levels':levels},open(OUT,'w'),ensure_ascii=False,indent=1)
for lv in levels:
    print(lv['title'])
    for c in lv['courses']: print('  ',c['title'],c['skill'],len(c['lessons']),'lessons', sum(len(l['videos']) for l in c['lessons']),'videos', sum(len(l['docs']) for l in c['lessons']),'docs')
