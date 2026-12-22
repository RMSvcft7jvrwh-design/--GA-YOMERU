"""Store public visible artifact in lossless compressed chunks. No API ids."""
import base64,gzip,hashlib,json,pathlib,sys
def digest(x):return hashlib.sha256(x).hexdigest()
def parts(src,folder):
    local=json.loads(pathlib.Path(src).read_text());local.pop("id",None)
    data=(json.dumps(local,ensure_ascii=False,sort_keys=True,separators=(',',':'))+'\n').encode()
    z=gzip.compress(data,mtime=0)
    folder=pathlib.Path(folder);folder.mkdir(parents=True,exist_ok=False)
    entries=[]
    for i in range(0,len(z),12000):
        chunk=z[i:i+12000];name=f"part-{len(entries):03}.txt";(folder/name).write_text(base64.b64encode(chunk).decode()+'\n')
        entries.append({"name":name,"sha256":digest(chunk),"bytes":len(chunk)})
    manifest={"encoding":"gzip+base64-chunks","parts":entries,"canonical_sha256":digest(data),"compressed_sha256":digest(z),"visible_sha256":digest(local["text"].encode()),"usage":local["usage"],"stop_reason":local["stop_reason"]}
    (folder/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
    return manifest
if __name__=='__main__':print(json.dumps(parts(sys.argv[1],sys.argv[2]),indent=2))
