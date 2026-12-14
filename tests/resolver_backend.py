import importlib.util
import json
import os
import subprocess
import tempfile
import time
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
        self.assertFalse(m.allowed_request({**h,"Host":"127.0.0.1:4181"},env))
        self.assertFalse(m.allowed_request({**h,"Sec-Fetch-Site":"cross-site"},env))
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

    def test_registered_youtube_uses_aac_resource_and_short_cache(self):
        video_id = "azI6hwG-bzY"
        expires = int(time.time()) + 300
        url = f"https://rr1---fixture.googlevideo.com/videoplayback?expire={expires}&id=synthetic"
        source = {"id":video_id,"title":"Synthetic recording","artist":"Fixture artist",
                  "album":"Fixture album","duration":6,"evidence":"https://example.org/permission"}
        with tempfile.TemporaryDirectory() as directory:
            registry = Path(directory) / "youtube-authorizations.json"
            registry.write_text(json.dumps({"videos":[source]}), encoding="utf-8")
            good = subprocess.CompletedProcess([],0,json.dumps({"url":url,"ext":"m4a","format_id":"140",
                "acodec":"mp4a.40.2","vcodec":"none","extractor_key":"Youtube"}),"")
            with patch.object(m,"YOUTUBE_REGISTRY_PATH",registry), patch.object(m,"version",return_value=m.VERSION), patch.object(m.subprocess,"run",return_value=good) as run:
                result = m.resolve_youtube(video_id)
                self.assertEqual(result["formatId"],"140")
                self.assertEqual(result["format"],"m4a")
                self.assertLessEqual(result["ttlMs"],60000)
                self.assertTrue(m.resolve_youtube(video_id)["cached"])
                self.assertEqual(run.call_count,1)
                self.assertEqual(run.call_args.args[0][-1],video_id)
                self.assertNotIn("VERCEL_OIDC_TOKEN",run.call_args.kwargs["env"])
                self.assertNotIn("HTTP_PROXY",run.call_args.kwargs["env"])

    def test_youtube_registry_rejects_unlisted_ids_bad_urls_and_expiry(self):
        video_id = "azI6hwG-bzY"
        source = {"id":video_id,"title":"Synthetic recording","artist":"Fixture artist",
                  "album":"Fixture album","duration":6,"evidence":"https://example.org/permission"}
        with tempfile.TemporaryDirectory() as directory:
            registry = Path(directory) / "youtube-authorizations.json"
            registry.write_text(json.dumps({"videos":[source]}), encoding="utf-8")
            with patch.object(m,"YOUTUBE_REGISTRY_PATH",registry):
                with self.assertRaises(m.ResolverError) as missing:
                    m.resolve_youtube("bbbbbbbbbbb")
                self.assertEqual(missing.exception.status,404)
                registry.write_text(json.dumps({"videos":[{**source,"evidence":"http://example.org/permission"}]}), encoding="utf-8")
                with self.assertRaises(m.ResolverError) as invalid:
                    m.load_youtube_sources()
                self.assertEqual(invalid.exception.code,"INVALID_YOUTUBE_REGISTRY")
                registry.write_text(json.dumps({"videos":[source]}), encoding="utf-8")
                expired = f"https://rr1---fixture.googlevideo.com/videoplayback?expire={int(time.time())-1}"
                result = subprocess.CompletedProcess([],0,json.dumps({"url":expired,"ext":"m4a","format_id":"140",
                    "acodec":"mp4a.40.2","vcodec":"none","extractor_key":"Youtube"}),"")
                with patch.object(m,"version",return_value=m.VERSION), patch.object(m.subprocess,"run",return_value=result):
                    with self.assertRaises(m.ResolverError) as expired_error:
                        m.resolve_youtube(video_id)
                    self.assertEqual(expired_error.exception.status,410)

    def test_server_environment_registry_precedes_local_and_hides_evidence(self):
        local_video = {"id":"azI6hwG-bzY","title":"Local recording","artist":"Fixture artist",
                       "album":"Fixture album","duration":6,"evidence":"https://local.example/permission"}
        remote_video = {"id":"bbC6hwG-bzY","title":"Preview recording","artist":"Fixture artist",
                        "album":"Fixture album","duration":6,"evidence":"https://private.example/document"}
        with tempfile.TemporaryDirectory() as directory:
            registry = Path(directory) / "youtube-authorizations.json"
            registry.write_text(json.dumps({"videos":[local_video]}), encoding="utf-8")
            with patch.object(m,"YOUTUBE_REGISTRY_PATH",registry), patch.dict(os.environ,{
                    "LANZO_YOUTUBE_AUTHORIZATIONS_JSON":json.dumps({"videos":[remote_video]})}):
                loaded = m.load_youtube_sources()
                self.assertEqual(list(loaded), [remote_video["id"]])
                public = m.public_youtube_sources()
                self.assertEqual(public[0]["id"], remote_video["id"])
                self.assertNotIn("evidence", public[0])
                os.environ["LANZO_YOUTUBE_AUTHORIZATIONS_JSON"] = "{invalid"
                with self.assertRaises(m.ResolverError) as invalid:
                    m.load_youtube_sources()
                self.assertEqual(invalid.exception.code,"INVALID_YOUTUBE_REGISTRY")

    def test_registry_defaults_empty_and_rejects_duplicate_json_keys(self):
        with tempfile.TemporaryDirectory() as directory:
            missing = Path(directory) / "missing.json"
            with patch.dict(os.environ,{},clear=True), patch.object(m,"YOUTUBE_REGISTRY_PATH",missing):
                self.assertEqual(m.load_youtube_sources(),{})
                os.environ["LANZO_YOUTUBE_AUTHORIZATIONS_JSON"] = '{"videos":[],"videos":[]}'
                with self.assertRaises(m.ResolverError) as invalid:
                    m.load_youtube_sources()
                self.assertEqual(invalid.exception.code,"INVALID_YOUTUBE_REGISTRY")

    def test_youtube_failure_diagnostics_are_bounded(self):
        cases = [
            ("ERROR: Sign in to confirm you're not a bot", (403, "YOUTUBE_ACCESS_REJECTED")),
            ("HTTP Error 429", (403, "YOUTUBE_ACCESS_REJECTED")),
            ("Unregistered YouTube transport", (502, "YOUTUBE_TRANSPORT_REJECTED")),
            ("Requested format is not available", (502, "NO_COMPATIBLE_AUDIO")),
            ("ModuleNotFoundError: No module named 'yt_dlp'", (503, "YOUTUBE_WORKER_ERROR")),
            ("SSL: certificate verify failed", (502, "YOUTUBE_NETWORK_ERROR")),
            ("Video unavailable", (502, "YOUTUBE_VIDEO_UNAVAILABLE")),
            ("https://example.invalid/?secret=private", (502, "YOUTUBE_UNAVAILABLE")),
        ]
        for stderr, expected in cases:
            self.assertEqual(m.classify_youtube_failure(stderr), expected)

    def test_personal_mode_is_explicit_and_preview_scoped(self):
        flag = {m.PERSONAL_YOUTUBE_ENV:"1"}
        self.assertFalse(m.personal_youtube_enabled({}))
        self.assertFalse(m.personal_youtube_enabled({**flag,"VERCEL_ENV":"production"}))
        self.assertFalse(m.personal_youtube_enabled({**flag,"VERCEL_ENV":"preview","VERCEL_GIT_COMMIT_REF":"other","VERCEL_URL":"test.vercel.app"}))
        self.assertTrue(m.personal_youtube_enabled({**flag,"VERCEL_ENV":"preview","VERCEL_GIT_COMMIT_REF":m.BRANCH,"VERCEL_URL":"test.vercel.app"}))
        self.assertTrue(m.personal_youtube_enabled(flag))
        video_id = "bbbbbbbbbbb"
        url = f"https://rr1---fixture.googlevideo.com/videoplayback?expire={int(time.time())+300}"
        good = subprocess.CompletedProcess([],0,json.dumps({"url":url,"ext":"m4a","format_id":"140",
            "acodec":"mp4a.40.2","vcodec":"none","extractor_key":"Youtube"}),"")
        with patch.dict(os.environ,{**flag,"LANZO_YOUTUBE_AUTHORIZATIONS_JSON":'{"videos":[]}'},clear=True), patch.object(m,"version",return_value=m.VERSION), patch.object(m.subprocess,"run",return_value=good) as run:
            self.assertEqual(m.resolve_youtube(video_id)["videoId"],video_id)
            self.assertEqual(run.call_count,1)
            with self.assertRaises(m.ResolverError):
                m.resolve_youtube("invalid")
            del os.environ[m.PERSONAL_YOUTUBE_ENV]
            with self.assertRaises(m.ResolverError) as denied:
                m.resolve_youtube(video_id)
            self.assertEqual(denied.exception.status,404)

    def test_registry_rejects_non_integer_duration_and_unknown_fields(self):
        source = {"id":"azI6hwG-bzY","title":"Fixture recording","artist":"Fixture artist",
                  "album":"Fixture album","duration":6,"evidence":"https://example.org/permission"}
        with tempfile.TemporaryDirectory() as directory:
            registry = Path(directory) / "youtube-authorizations.json"
            with patch.dict(os.environ,{},clear=True), patch.object(m,"YOUTUBE_REGISTRY_PATH",registry):
                for item in ({**source,"duration":6.5},{**source,"unlisted":True}):
                    registry.write_text(json.dumps({"videos":[item]}), encoding="utf-8")
                    with self.assertRaises(m.ResolverError) as invalid:
                        m.load_youtube_sources()
                    self.assertEqual(invalid.exception.code,"INVALID_YOUTUBE_REGISTRY")

if __name__ == "__main__":
    unittest.main()
