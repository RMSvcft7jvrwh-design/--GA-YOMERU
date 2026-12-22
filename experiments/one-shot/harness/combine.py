"""Extract complete files with exact bytes; combine v1 with complete v2.
No generated source is edited, no synthetic closing markers are added.
"""
import hashlib, json, pathlib, re, sys
def sha(b): return hashlib.sha256(b).hexdigest()
def parse(text, allow_cut=False):
    lines=text.splitlines(keepends=True)
    if not lines or lines[0].rstrip('\r\n')!='<<<BEGIN PROJECT>>>':
        raise ValueError('missing BEGIN PROJECT')
    files={}
    i=1
    while i<len(lines):
        line=lines[i].rstrip('\r\n')
        if line=='<<<END PROJECT>>>':
            if i!=len(lines)-1: raise ValueError('extraneous content after project end')
            return files, None, True
        m=re.fullmatch(r'<<<FILE ([A-Za-z0-9_./-]+)>>>',line)
        if not m:
            raise ValueError(f'bad file marker line {i+1}')
        name=m[1];parts=name.split('/')
        if any(x in ('','.','..','.git','.agents','.codex','.aws') or x.startswith('.env') for x in parts) or name in files:
            raise ValueError('unsafe or duplicate path: '+name)
        i+=1;start=i
        while i<len(lines) and lines[i].rstrip('\r\n')!='<<<END FILE>>>':
            if lines[i].startswith(('<<<FILE ','<<<END PROJECT>>>','<<<BEGIN PROJECT>>>')):
                raise ValueError('unexpected nested marker')
            i+=1
        if i==len(lines):
            if allow_cut: return files,name,False
            raise ValueError('truncated file '+name)
        files[name]=''.join(lines[start:i]).encode('utf-8')
        i+=1
    if allow_cut:return files,None,False
    raise ValueError('missing END PROJECT')

def combine(text1,text2,target):
    a,cut,done=parse(text1,True)
    b,_,done2=parse(text2)
    if not b or not done2:raise ValueError('v2 must be a complete response')
    if cut and cut not in b:raise ValueError('v2 omitted truncated file '+cut)
    merged={**a,**b}
    for path in merged:
        parts=path.split('/')
        if any('/'.join(parts[:i]) in merged for i in range(1,len(parts))):
            raise ValueError('file/directory collision '+path)
    target.mkdir(parents=True,exist_ok=False)
    for name,c in merged.items():
        p=target/name
        p.parent.mkdir(parents=True,exist_ok=True)
        p.write_bytes(c)
    return {'v1_sha256':sha(text1.encode()),'v2_sha256':sha(text2.encode()),'v1_complete':done,'v1_cut':cut,'v1_closed_files':len(a),'v2_closed_files':len(b),'files':{n:{'source':'v2' if n in b else 'v1','bytes':len(c),'sha256':sha(c)} for n,c in merged.items()}}
if __name__=='__main__':
    d1,d2=(json.loads(pathlib.Path(p).read_text())['text'] for p in sys.argv[1:3])
    print(json.dumps(combine(d1,d2,pathlib.Path(sys.argv[3])),ensure_ascii=False,indent=2))
