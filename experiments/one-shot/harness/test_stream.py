import unittest, io, json, tempfile, pathlib
import fable_guard as g
def sse(events):return io.BytesIO(b''.join(('event: '+e['type']+'\ndata: '+json.dumps(e)+'\n\n').encode() for e in events))
def events():
 return [
 {'type':'message_start','message':{'id':'fixture','model':g.MODEL,'usage':{'input_tokens':20,'output_tokens':1}}},
 {'type':'content_block_start','index':0,'content_block':{'type':'thinking','thinking':'PRIVATE'}},
 {'type':'content_block_delta','index':0,'delta':{'type':'thinking_delta','thinking':'PRIVATE'}},
 {'type':'content_block_stop','index':0},
 {'type':'content_block_start','index':1,'content_block':{'type':'text','text':''}},
 {'type':'content_block_delta','index':1,'delta':{'type':'text_delta','text':'日本語\n'}},
 {'type':'content_block_delta','index':1,'delta':{'type':'text_delta','text':'abc'}},
 {'type':'content_block_stop','index':1},
 {'type':'message_delta','delta':{'stop_reason':'end_turn'},'usage':{'output_tokens':100}},
 {'type':'message_stop'}]
class StreamTest(unittest.TestCase):
 def setUp(self):self.t=tempfile.TemporaryDirectory();self.p=pathlib.Path(self.t.name)/'partial.json';self.a=g.StreamAccumulator(self.p)
 def tearDown(self):self.t.cleanup()
 def test_exact_visible_and_cumulative(self):
  r=self.a.read(sse(events()));self.assertEqual(r['content'][0]['text'],'日本語\nabc');self.assertEqual(r['usage'],{'input_tokens':20,'output_tokens':100})
  self.a.checkpoint();self.assertNotIn('PRIVATE',self.p.read_text())
 def test_interrupted(self):
  with self.assertRaisesRegex(RuntimeError,'disconnected'): self.a.read(sse(events()[:-1]))
  self.a.checkpoint();self.assertIn('abc',self.p.read_text());self.assertNotIn('PRIVATE',self.p.read_text())
 def test_error(self):
  with self.assertRaisesRegex(RuntimeError,'stream error'): self.a.read(sse(events()[:6]+[{'type':'error','error':{'message':'secret'}}]))
 def test_full_reservation(self):
  d={'baseline_microusd':g.BASELINE,'entries':[]}
  e=g.reserve(d,128000,47400000,g.stamp(),'prompt',self.p);self.assertEqual(e['reserved_microusd'],13120000)
 def test_stream_balance_delta(self):
  d={'entries':[{'status':'awaiting_balance','stream':True,'completed_at':g.stamp(),'pre_balance_microusd':47400000,'actual_microusd':1000000}]}
  with self.assertRaisesRegex(RuntimeError,'reconcile'):g.confirm(d,47400000,g.stamp())
  g.confirm(d,46400000,g.stamp());self.assertEqual(d['entries'][-1]['status'],'settled')
if __name__=='__main__':unittest.main()
