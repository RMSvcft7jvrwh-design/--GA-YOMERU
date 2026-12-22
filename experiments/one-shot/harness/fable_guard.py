#!/usr/bin/env python3
"""Development-only Fable gateway. Never embed in shipped PWA.
All amounts are integer micro-USD. Run with a private persistent ledger.
"""
import argparse, contextlib, datetime as dt, decimal, fcntl, hashlib, json
import os, pathlib, re, subprocess, sys, tempfile, urllib.request, urllib.parse, uuid, time, gzip, base64

MODEL = "claude-fable-5-2"
URL = "https://api.anthropic.com/v1/messages"
API_VERSION = "2026-10-21"
CAP = 48_000_000
# Standard, global inference only, no tools/cache. Model limits and rates
# verified 2026-12-22; reverify before any later session.
INPUT_MAX = 1_000_000
INPUT_RATE = 8
OUTPUT_RATE = 40
OUTPUT_LIMIT = 128_000
MARGIN = 20_000  # 2 cents for displayed-credit rounding
BASELINE = 904  # prior project connection check, 23 input / 18 output
UTC = dt.timezone.utc

def now(): return dt.datetime.now(UTC)
def stamp(): return now().isoformat()
def digest(s): return hashlib.sha256(s if isinstance(s, bytes) else s.encode()).hexdigest()
def amount(s):
    d = decimal.Decimal(str(s)) * 1_000_000
    if not d.is_finite() or d < 0 or d != d.to_integral_value():
        raise ValueError("invalid dollar amount")
    return int(d)
def atomic(path, obj):
    path = pathlib.Path(path)
    fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=".tmp-")
    try:
        with os.fdopen(fd, "w", encoding="utf8") as f:
            json.dump(obj, f, ensure_ascii=False, indent=2)
            f.write("\n")
            f.flush(); os.fsync(f.fileno())
        os.replace(tmp, path)
        dfd = os.open(path.parent, os.O_DIRECTORY)
        try: os.fsync(dfd)
        finally: os.close(dfd)
    finally:
        if os.path.exists(tmp): os.unlink(tmp)

@contextlib.contextmanager
def locked(path):
    path = pathlib.Path(path)
    if not path.parent.is_dir(): raise RuntimeError("private ledger directory required")
    with open(str(path)+".lock", "a", encoding="utf8") as f:
        fcntl.flock(f, fcntl.LOCK_EX)
        yield path

def init(path):
    with locked(path) as p:
        if p.exists(): raise RuntimeError("ledger already exists; never reset")
        atomic(p, {"schema":1,"cap_microusd":CAP,"baseline_microusd":BASELINE,"entries":[]})

def load(path):
    d=json.loads(path.read_text(encoding="utf8"))
    if d["schema"]!=1 or d["cap_microusd"]!=CAP or d["baseline_microusd"]!=BASELINE:
        raise RuntimeError("ledger schema/cap/baseline mismatch")
    return d

def freshness(ts):
    t=dt.datetime.fromisoformat(ts)
    if t.tzinfo is None or not -2 <= (now()-t).total_seconds() <= 300:
        raise RuntimeError("fresh Console observation required (within 5 minutes)")
    return t

def spent(d):
    return d["baseline_microusd"] + sum(e["actual_microusd"] for e in d["entries"]
                                     if e["status"] in ("settled","awaiting_balance"))

def reserve(d, max_tokens, balance, checked, prompt, output):
    freshness(checked)
    if not 1 <= max_tokens <= OUTPUT_LIMIT: raise RuntimeError("output limit")
    if any(e["status"]!="settled" or not e.get("git_commit") for e in d["entries"]):
        raise RuntimeError("unresolved call or unarchived response; stop pending reconciliation")
    # Upper bound uses the entire model context, not an estimated token count.
    upper = INPUT_MAX*INPUT_RATE + max_tokens*OUTPUT_RATE
    if spent(d)+upper > CAP: raise RuntimeError("project budget would be exceeded")
    if upper + MARGIN > balance: raise RuntimeError("insufficient verified promotional credit")
    if output.exists(): raise RuntimeError("output already exists")
    e={"id":str(uuid.uuid4()),"status":"reserved","at":stamp(),"model":MODEL,
       "prompt_sha256":digest(prompt),"max_tokens":max_tokens,
       "reserved_microusd":upper,"pre_balance_microusd":balance,
       "pre_balance_checked_at":checked}
    d["entries"].append(e)
    return e

def settle(d, e, response, output):
    if response.get("model")!=MODEL: raise RuntimeError("unexpected model")
    u=response["usage"]
    if u.get("speed","standard")!="standard" or u.get("inference_geo","global")!="global":
        raise RuntimeError("unexpected pricing tier")
    for k in ("cache_read_input_tokens","cache_creation_input_tokens"):
        if u.get(k,0)!=0: raise RuntimeError("unexpected cache usage")
    if u.get("server_tool_use"): raise RuntimeError("unexpected server tool fee")
    i,o=u["input_tokens"],u["output_tokens"]
    if type(i) is not int or type(o) is not int or not (0<=i<=INPUT_MAX and 0<=o<=e["max_tokens"]):
        raise RuntimeError("unexpected usage")
    actual=i*INPUT_RATE+o*OUTPUT_RATE
    if actual>e["reserved_microusd"]: raise RuntimeError("charge exceeded reserved amount")
    visible=[x["text"] for x in response["content"] if x["type"]=="text"]
    if any(x["type"] not in ("text","thinking","redacted_thinking") for x in response["content"]):
        raise RuntimeError("unexpected content type")
    artifact={"id":response.get("id"),"model":MODEL,"text":"\n".join(visible),
              "stop_reason":response.get("stop_reason"),"usage":{"input_tokens":i,"output_tokens":o},
              "actual_microusd":actual}
    if e.get("stream"): artifact["visible_blocks"]=visible
    atomic(output,artifact)
    e.update(status="awaiting_balance",actual_microusd=actual,usage=artifact["usage"],
             response_id=artifact["id"],output_sha256=digest(output.read_bytes()),completed_at=stamp())
    return artifact

def confirm(d, balance, checked):
    t=freshness(checked)
    if not d["entries"] or d["entries"][-1]["status"]!="awaiting_balance":
        raise RuntimeError("no completed response awaiting account balance check")
    e=d["entries"][-1]
    if t < dt.datetime.fromisoformat(e["completed_at"]): raise RuntimeError("post-check precedes response")
    if e.get("stream") and abs(e["pre_balance_microusd"]-balance-e["actual_microusd"])>MARGIN:
        raise RuntimeError("balance delta does not reconcile to streaming usage")
    if balance > e["pre_balance_microusd"]+MARGIN:
        raise RuntimeError("unexpected added credit; stop")
    e.update(status="settled",post_balance_microusd=balance,post_balance_checked_at=checked)

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs): raise RuntimeError("redirect refused")

class StreamAccumulator:
    """Only store visible text and accounting metadata. Errors retain reservations."""
    def __init__(self, partial):
        self.partial=pathlib.Path(partial); self.meta={}; self.blocks={}; self.types={}
        self.usage={}; self.stop=None; self.done=False; self.last=time.monotonic()
        self.started=False; self.saw_delta=False; self.open_blocks=set()
    def checkpoint(self):
        atomic(self.partial, {"model":self.meta.get("model"),"text_blocks":[self.blocks[k] for k in sorted(self.blocks)],
                  "usage_observed":{k:v for k,v in self.usage.items() if k in ("input_tokens","output_tokens")},
                  "stop_reason_observed":self.stop,"complete":False})
    def event(self, event):
        t=event.get("type")
        if t=="error": raise RuntimeError("stream error")
        if t=="message_start":
            if self.started: raise RuntimeError("duplicate start")
            m=event["message"]; self.meta={k:m.get(k) for k in ("id","model")}
            if self.meta["model"]!=MODEL: raise RuntimeError("unexpected model")
            self.usage.update(m["usage"]); self.started=True
        elif t=="content_block_start":
            if not self.started or event["index"] in self.types: raise RuntimeError("bad block start")
            i=event["index"]; b=event["content_block"]; typ=b["type"]
            if typ not in ("text","thinking","redacted_thinking"): raise RuntimeError("unexpected content type")
            self.types[i]=typ;self.open_blocks.add(i)
            if typ=="text":self.blocks[i]=b.get("text","")
        elif t=="content_block_delta":
            i=event["index"]; delta=event["delta"]
            if i not in self.open_blocks: raise RuntimeError("bad block delta")
            if delta.get("type")=="text_delta":
                if self.types[i]!="text": raise RuntimeError("non-text content")
                self.blocks[i]+=delta["text"]
        elif t=="content_block_stop":
            self.open_blocks.remove(event["index"])
        elif t=="message_delta":
            if not self.started: raise RuntimeError("bad message delta")
            self.saw_delta=True; self.usage.update(event["usage"])
            self.stop=event["delta"].get("stop_reason") or self.stop
        elif t=="message_stop":
            if not self.started or not self.saw_delta or not self.stop or self.open_blocks: raise RuntimeError("incomplete message")
            self.done=True
        if time.monotonic()-self.last>15:
            self.checkpoint();self.last=time.monotonic()
    def read(self, r):
        fields=[]
        for raw in r:
            line=raw.decode("utf-8").rstrip("\r\n")
            if not line:
                if fields:
                    self.event(json.loads("\n".join(fields)));fields=[]
                    if self.done: break
            elif line.startswith("data:"):
                fields.append(line[5:].removeprefix(" "))
        if not self.done: raise RuntimeError("stream disconnected before message_stop")
        return {**self.meta,"usage":self.usage,"stop_reason":self.stop,
                "content":[{"type":"text","text":self.blocks[i]} for i in sorted(self.blocks)]}

def call_live(args):
    # Credential stays in process memory only; do not echo, log or write it.
    token=subprocess.run([args.ant,"--profile",args.profile,"auth","print-credentials","--access-token"],
                         check=True, stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,
                         text=True, timeout=30).stdout.strip()
    if not token or "\n" in token: raise RuntimeError("credential unavailable")
    prompt=args.prompt.read_text(encoding="utf8")
    if len(prompt.encode())>1_000_000: raise RuntimeError("input byte guard")
    with locked(args.ledger) as path:
        d=load(path)
        e=reserve(d,args.max_tokens,amount(args.balance),args.checked_at,prompt,args.output)
        e["effort"]=args.effort
        e["stream"]=True
        atomic(path,d)  # durably reserve before the only HTTP request
        body={"model":MODEL,"max_tokens":args.max_tokens,"messages":[{"role":"user","content":prompt}],
              "inference_geo":"global","stream":True,"output_config":{"effort":args.effort}}
        req=urllib.request.Request(URL,method="POST",data=json.dumps(body).encode(),
            headers={"Authorization":"Bearer "+token,"anthropic-version":API_VERSION,
                     "content-type":"application/json"})
        stream=StreamAccumulator(args.output.with_suffix(".partial.json"))
        try:
            with urllib.request.build_opener(NoRedirect).open(req, timeout=600) as r:
                response=stream.read(r)
            artifact=settle(d,e,response,args.output)
            atomic(path,d)
            stream.partial.unlink(missing_ok=True)
            print(json.dumps({"response_saved":True,"usage":artifact["usage"],
                              "actual_microusd":artifact["actual_microusd"],
                              "project_spent_microusd":spent(d),
                              "requires_post_balance":True}))
        except Exception:
            # Do not print raw exceptions/headers, retry or release a possibly billed call.
            try: stream.checkpoint()
            except Exception: pass
            print("STOP: call outcome uncertain; reservation retained; inspect Console.",file=sys.stderr)
            raise SystemExit(2)

def archive(d, commit, repo_path, local_response):
    if not re.fullmatch(r"[0-9a-f]{40}",commit):
        raise RuntimeError("commit SHA required")
    if not re.fullmatch(r"docs/fable-results/[A-Za-z0-9_-]+(?:/manifest)?[.]json",repo_path):
        raise RuntimeError("archive path must be within docs/fable-results")
    if not d["entries"] or d["entries"][-1]["status"]!="settled":
        raise RuntimeError("post-balance check required")
    e=d["entries"][-1]
    if e.get("git_commit"): raise RuntimeError("archive receipt already exists")
    if digest(local_response.read_bytes())!=e["output_sha256"]:
        raise RuntimeError("local artifact changed")
    local=json.loads(local_response.read_text(encoding="utf8"))
    # Request identifiers are retained only locally; other public fields must match.
    local.pop("id",None)
    url="https://raw.githubusercontent.com/RMSvcft7jvrwh-design/CODE-GA-YOMERU/"+commit+"/"+urllib.parse.quote(repo_path,safe="/")
    with urllib.request.build_opener(NoRedirect).open(url,timeout=30) as r:
        remote=json.load(r)
    if repo_path.endswith("/manifest.json"):
        if remote.get("encoding")!="gzip+base64-chunks": raise RuntimeError("bad manifest")
        chunks=[]
        for j,part in enumerate(remote["parts"]):
            name=f"part-{j:03}.txt"
            if part["name"]!=name:raise RuntimeError("part order mismatch")
            with urllib.request.build_opener(NoRedirect).open(url.rsplit("/",1)[0]+"/"+name,timeout=30) as r:
                blob=base64.b64decode(r.read().strip(),validate=True)
            if len(blob)!=part["bytes"] or digest(blob)!=part["sha256"]:raise RuntimeError("part mismatch")
            chunks.append(blob)
        compressed=b"".join(chunks)
        if digest(compressed)!=remote["compressed_sha256"]:raise RuntimeError("compressed mismatch")
        data=gzip.decompress(compressed)
        if digest(data)!=remote["canonical_sha256"] or digest(local["text"])!=remote["visible_sha256"]:raise RuntimeError("whole artifact mismatch")
        remote=json.loads(data)
    if remote!=local: raise RuntimeError("GitHub artifact mismatch")
    e.update(git_commit=commit,git_path=repo_path,archived_at=stamp())

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument("--ledger",type=pathlib.Path,required=True)
    subs=ap.add_subparsers(dest="cmd",required=True)
    subs.add_parser("init")
    subs.add_parser("status")
    ar=subs.add_parser("archive")
    ar.add_argument("--commit",required=True);ar.add_argument("--repo-path",required=True);ar.add_argument("--response",type=pathlib.Path,required=True)
    run=subs.add_parser("run")
    run.add_argument("--ant",required=True);run.add_argument("--profile",required=True)
    run.add_argument("--prompt",type=pathlib.Path,required=True);run.add_argument("--output",type=pathlib.Path,required=True)
    run.add_argument("--max-tokens",type=int,required=True)
    run.add_argument("--effort",choices=("low","medium","high","xhigh","max"),required=True)
    for p in (run,subs.add_parser("confirm")):
        p.add_argument("--balance",required=True);p.add_argument("--checked-at",required=True)
    args=ap.parse_args()
    os.umask(0o077)
    if args.cmd=="init": init(args.ledger)
    elif args.cmd=="run": call_live(args)
    else:
        with locked(args.ledger) as path:
            d=load(path)
            if args.cmd=="confirm":
                confirm(d,amount(args.balance),args.checked_at);atomic(path,d)
            elif args.cmd=="archive":
                archive(d,args.commit,args.repo_path,args.response);atomic(path,d)
            print(json.dumps({"project_spent_microusd":spent(d),"limit_microusd":CAP,
               "blocked":any(e["status"]!="settled" or not e.get("git_commit") for e in d["entries"]),"entries":d["entries"]},
               ensure_ascii=False))

if __name__=="__main__":
    try: main()
    except (RuntimeError,ValueError,KeyError,OSError,subprocess.SubprocessError) as exc:
        # Error types only; don't expose tokens or raw request data.
        print("STOP:",type(exc).__name__,file=sys.stderr);sys.exit(2)

