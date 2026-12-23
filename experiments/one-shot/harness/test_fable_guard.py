import tempfile, pathlib, datetime as dt, unittest, json, io
from unittest.mock import patch
import fable_guard as g
class GuardTest(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory(); self.p=pathlib.Path(self.tmp.name)
  self.ledger=self.p/"ledger.json";g.init(self.ledger);self.d=g.load(self.ledger)
 def tearDown(self):self.tmp.cleanup()
 def reserve(self,n=128,balance=48_850_000): return g.reserve(self.d,n,balance,g.stamp(),"test",self.p/"output.json")
 def test_init_no_reset(self):
  with self.assertRaises(RuntimeError):g.init(self.ledger)
 def test_budget_refusal_before_transport(self):
  self.d["entries"]=[{"status":"settled","actual_microusd":40_000_000,"git_commit":"a"*40}]
  with self.assertRaisesRegex(RuntimeError,"project budget"):self.reserve()
  self.assertEqual(len(self.d["entries"]),1)
 def test_credit_refusal(self):
  with self.assertRaisesRegex(RuntimeError,"insufficient"):self.reserve(balance=8_000_000)
  self.assertEqual(self.d["entries"],[])
 def test_pending_blocks(self):
  self.reserve()
  with self.assertRaisesRegex(RuntimeError,"unresolved"):self.reserve()
 def test_output_cap(self):
  with self.assertRaisesRegex(RuntimeError,"output limit"):self.reserve(n=g.OUTPUT_LIMIT+1)
 def test_stale_observation(self):
  with self.assertRaisesRegex(RuntimeError,"fresh Console"):
   g.reserve(self.d,128,48_850_000,(g.now()-dt.timedelta(minutes=10)).isoformat(),"test",self.p/"a")
 def test_response_and_postcheck(self):
  e=self.reserve()
  response={"model":g.MODEL,"id":"fixture","content":[{"type":"text","text":"OK"}],
            "usage":{"input_tokens":23,"output_tokens":18},"stop_reason":"end_turn"}
  result=g.settle(self.d,e,response,self.p/"output.json")
  self.assertEqual(result["actual_microusd"],904)
  self.assertEqual(json.loads((self.p/"output.json").read_text())["text"],"OK")
  with self.assertRaisesRegex(RuntimeError,"unresolved"):g.reserve(self.d,128,48_850_000,g.stamp(),"test",self.p/"next")
  g.confirm(self.d,48_850_000,g.stamp());self.assertEqual(g.spent(self.d),1808)
 def test_archive_required_before_next_call(self):
  e=self.reserve();path=self.p/"output.json";g.settle(self.d,e,{"model":g.MODEL,"content":[{"type":"text","text":"OK"}],"usage":{"input_tokens":2,"output_tokens":1}},path);g.confirm(self.d,48_850_000,g.stamp())
  with self.assertRaisesRegex(RuntimeError,"unarchived"):g.reserve(self.d,128,48_850_000,g.stamp(),"test",self.p/"next")
  local=json.loads(path.read_text());local.pop("id")
  class Remote:
   def open(self,*args,**kwargs):return io.BytesIO(json.dumps(local).encode())
  with patch.object(g.urllib.request,"build_opener",return_value=Remote()):
   g.archive(self.d,"a"*40,"docs/fable-results/test.json",path)
  g.reserve(self.d,128,48_850_000,g.stamp(),"test",self.p/"next")
 def test_unexpected_usage_keeps_reservation(self):
  e=self.reserve()
  response={"model":g.MODEL,"content":[],"usage":{"input_tokens":2,"output_tokens":129}}
  with self.assertRaises(RuntimeError):g.settle(self.d,e,response,self.p/"output.json")
  self.assertEqual(e["status"],"reserved")
 def test_credit_increase_blocks(self):
  e=self.reserve();g.settle(self.d,e,{"model":g.MODEL,"content":[],"usage":{"input_tokens":2,"output_tokens":1}},self.p/"output.json")
  with self.assertRaisesRegex(RuntimeError,"added credit"):g.confirm(self.d,49_000_000,g.stamp())
 def test_guard_never_reuses_output(self):
  o=self.p/"output.json";o.write_text("keep")
  with self.assertRaisesRegex(RuntimeError,"already exists"):self.reserve()
  self.assertEqual(o.read_text(),"keep")
if __name__=="__main__":unittest.main(verbosity=2)

