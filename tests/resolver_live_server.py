# CI-only HTTP harness. Simulates platform environment, not Vercel authentication.
import importlib.util
import os
from http.server import ThreadingHTTPServer
from pathlib import Path

spec=importlib.util.spec_from_file_location("resolver",Path(__file__).resolve().parents[1]/"api/authorized-resolver.py")
m=importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)
os.environ.update(VERCEL_ENV="preview",VERCEL_GIT_COMMIT_REF=m.BRANCH,VERCEL_URL="lanzo-music-ci-fdxrulis-projects.vercel.app")
ThreadingHTTPServer(("127.0.0.1",4181),m.handler).serve_forever()
