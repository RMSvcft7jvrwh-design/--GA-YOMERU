"""Mechanical extraction only. Fable's source bytes are not corrected."""
import pathlib,re,json,hashlib,sys
def sha(v):return hashlib.sha256(v).hexdigest()
def extract(raw,target):
    text=raw['text'];lines=text.splitlines(keepends=True)
    if not lines or lines[0].rstrip('\r\n')!='<<<BEGIN PROJECT>>>':raise ValueError('missing opening marker')
    if lines[-1].rstrip('\r\n')!='<<<END PROJECT>>>':raise ValueError('missing closing marker')
    i=1;files={}
    while i<len(lines)-1:
        h=re.fullmatch(r'<<<FILE ([A-Za-z0-9_./-]+)>>>\r?\n',lines[i])
        if not h:raise ValueError(f'bad file marker at line {i+1}')
        name=h.group(1);parts=name.split('/')
        if any(x in ('','.','..','.git','.agents','.codex','.aws','.env') for x in parts) or name in files:raise ValueError('unsafe/duplicate path: '+name)
        if any(x.startswith('.env') for x in parts):raise ValueError('unsafe env path')
        i+=1;start=i
        while i<len(lines)-1 and lines[i].rstrip('\r\n')!='<<<END FILE>>>':i+=1
        if i>=len(lines)-1:raise ValueError('unterminated file: '+name)
        content=''.join(lines[start:i]).encode();files[name]=content;i+=1
    if not files:raise ValueError('no files')
    target.mkdir(parents=True,exist_ok=False)
    for name,content in files.items():
        p=target/name;p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(content)
    return {"files":{n:{"bytes":len(c),"sha256":sha(c)} for n,c in files.items()},"visible_sha256":sha(text.encode())}
if __name__=='__main__':
    d=json.loads(pathlib.Path(sys.argv[1]).read_text())
    print(json.dumps(extract(d,pathlib.Path(sys.argv[2])),indent=2))
