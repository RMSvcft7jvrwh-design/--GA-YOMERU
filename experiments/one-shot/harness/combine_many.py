"""Only mechanical integration of successive Fable outputs, no repairs."""
import json,pathlib,sys
from combine import parse,sha

def combine_many(texts,target):
    merged={};sources={};meta=[];missing=set()
    for i,text in enumerate(texts,1):
        files,cut,done=parse(text,allow_cut=i<len(texts))
        if not files:raise ValueError('No closed files in version '+str(i))
        missing.difference_update(files)
        if cut:missing.add(cut)
        for n,c in files.items(): merged[n]=c;sources[n]=i
        meta.append({'version':i,'sha256':sha(text.encode()),'complete':done,'cut':cut,'closed_files':len(files)})
    if missing:raise ValueError('Missing full reemission: '+repr(sorted(missing)))
    for name in merged:
        parts=name.split('/')
        if any('/'.join(parts[:i]) in merged for i in range(1,len(parts))):
            raise ValueError('File/dir collision '+name)
    target.mkdir(parents=True,exist_ok=False)
    for name,c in merged.items():
        p=target/name;p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(c)
    return {'versions':meta,'files':{name:{'source':sources[name],'bytes':len(c),'sha256':sha(c)} for name,c in merged.items()}}
if __name__=='__main__':
    texts=[json.loads(pathlib.Path(p).read_text())['text'] for p in sys.argv[1:-1]]
    print(json.dumps(combine_many(texts,pathlib.Path(sys.argv[-1])),ensure_ascii=False,indent=2))
