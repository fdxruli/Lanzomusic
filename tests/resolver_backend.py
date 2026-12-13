import importlib.util
import json
import subprocess
import unittest
from pathlib import Path
from unittest.mock import patch

spec = importlib.util.spec_from_file_location("resolver", Path(__file__).resolve().parents[1] / "api/authorized-resolver.py")
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)

class Tests(unittest.TestCase):
    def setUp(self):
        m.CACHE.clear()
        m.REQUESTS.clear()

    def test_guards(self):
        host = "lanzo-music-ci-fdxrulis-projects.vercel.app"
        env = {"VERCEL_ENV":"preview","VERCEL_GIT_COMMIT_REF":m.BRANCH,"VERCEL_URL":host}
        h = {"Host":host,"Origin":"https://"+host}
        self.assertTrue(m.allowed_request(h,env))
        self.assertFalse(m.allowed_request(h,{**env,"VERCEL_ENV":"production"}))
        self.assertFalse(m.allowed_request({**h,"Origin":"https://other.example"},env))
        with self.assertRaises(m.ResolverError):
            m.resolve("https://127.0.0.1")
        u = m.SOURCES["goldberg-01"]["url"]
        self.assertFalse(m.same_resource(u+"?secret=x",u))
        self.assertFalse(m.same_resource("https://127.0.0.1/x",u))

    def test_cache_and_timeout(self):
        u = m.SOURCES["goldberg-01"]["url"]
        good = subprocess.CompletedProcess([],0,json.dumps({"url":u,"ext":"mp3","extractor_key":"Generic","direct":True}),"")
        with patch.object(m,"version",return_value=m.VERSION), patch.object(m.subprocess,"run",return_value=good) as run:
            self.assertFalse(m.resolve("goldberg-01")["cached"])
            self.assertTrue(m.resolve("goldberg-01")["cached"])
            self.assertEqual(run.call_count,1)
            self.assertEqual(run.call_args.args[0][-2],u)
            self.assertNotIn('VERCEL_OIDC_TOKEN',run.call_args.kwargs['env'])
            m.CACHE["goldberg-01"]["deadline"]=0
            m.resolve("goldberg-01")
            self.assertEqual(run.call_count,2)
        m.CACHE.clear()
        with patch.object(m,"version",return_value=m.VERSION), patch.object(m.subprocess,"run",side_effect=subprocess.TimeoutExpired([],9)):
            with self.assertRaises(m.ResolverError) as e:
                m.resolve("goldberg-01")
            self.assertEqual(e.exception.status,504)

if __name__ == "__main__":
    unittest.main()
