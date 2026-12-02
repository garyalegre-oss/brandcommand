import hashlib,io,json,os,unittest,urllib.error
from unittest.mock import patch
import cloud_daily as cloud
import run_once as worker

class CloudTests(unittest.TestCase):
    def job(self,g=None):
        g=g or {**worker.read(worker.FIXTURE),'rules_sha256':worker.RULES_SHA}
        g['sources']=g['sources'][:3]
        for s,name in zip(g['sources'],['wclc-results.html','loto-quebec.html','rules.pdf']):s['file']=name
        raw=json.dumps(g);return {'inputJson':raw,'input_hash':hashlib.sha256(raw.encode()).hexdigest(),'draw_key':g['slug']+'-'+g['date'],'id':'00000000-0000-4000-8000-000000000001','lease':'a'*64}
    def test_valid(self):self.assertEqual(cloud.validate_input(self.job())['numbers'],[9,15,20,23,26,31])
    def test_modified_input(self):
        j=self.job();j['inputJson']+=' '
        with self.assertRaises(ValueError):cloud.validate_input(j)
    def test_source_allowlist(self):
        j=self.job();g=json.loads(j['inputJson']);g['sources'][0]['url']='https://evil.invalid'
        with self.assertRaises(ValueError):cloud.validate_input(self.job(g))
    def test_disabled_never_calls_server(self):
        with patch.dict(os.environ,{'CLOUD_AUTOMATION_ENABLED':'false'}),patch.object(worker,'send') as send:cloud.main();send.assert_not_called()
    def test_paused_no_render(self):
        with patch.dict(os.environ,{'CLOUD_AUTOMATION_ENABLED':'true','EVIDRAW_CLOUD_TOKEN':'a'*64}),patch.object(worker,'send',return_value={'paused':True}),patch.object(worker,'execute') as execute:cloud.main();execute.assert_not_called()
    def test_empty_no_render(self):
        with patch.dict(os.environ,{'CLOUD_AUTOMATION_ENABLED':'true','EVIDRAW_CLOUD_TOKEN':'a'*64}),patch.object(worker,'send',return_value={'job':None}),patch.object(worker,'execute') as execute:cloud.main();execute.assert_not_called()
    def test_safe_http_detail_redacts_tokens(self):
        body=io.BytesIO(json.dumps({'error':'YouTube upload failed for Bearer secret123 and '+'a'*64}).encode())
        err=urllib.error.HTTPError('https://evidraw.com',502,'Bad Gateway',{},body)
        detail=cloud.safe_http_detail(err)
        self.assertIn('HTTP 502',detail)
        self.assertNotIn('secret123',detail)
        self.assertNotIn('a'*24,detail)
    def test_transient_retry_recovers_on_502(self):
        err=urllib.error.HTTPError('https://evidraw.com',502,'Bad Gateway',{},io.BytesIO(b'{"error":"gateway timeout"}'))
        with patch.object(worker,'send',side_effect=[err,{'paused':True}]) as send,patch.object(cloud.time,'sleep'):
            res=cloud.send_with_transient_retry('a'*64,{'action':'discover'},'discover',retries=2)
            self.assertEqual(res,{'paused':True})
            self.assertEqual(send.call_count,2)
if __name__=='__main__':unittest.main()
