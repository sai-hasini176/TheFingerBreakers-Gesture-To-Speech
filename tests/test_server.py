import unittest
from fastapi.testclient import TestClient
from app import app
class ServerTests(unittest.TestCase):
 def test_routes(self):
  with TestClient(app) as c:
   for route in ["/","/static/app.js","/static/engine.js","/static/style.css","/health"]:
    r=c.get(route);self.assertEqual(r.status_code,200);self.assertEqual(r.headers["x-content-type-options"],"nosniff")
   self.assertEqual(c.post('/api/predict',json={}).status_code,404)
   self.assertEqual(c.get('/static/../app.py').status_code,404)
   self.assertIn("frame-ancestors 'none'",c.get('/').headers['content-security-policy'])
if __name__=='__main__':unittest.main()

class WindowsMimeTests(unittest.TestCase):
 def test_windows_registry_mime_override(self):
  import mimetypes
  original_mjs = mimetypes.guess_type("a.mjs")[0]
  original_wasm = mimetypes.guess_type("a.wasm")[0]
  try:
   mimetypes.add_type("text/plain", ".mjs")
   mimetypes.add_type("application/octet-stream", ".wasm")
   with TestClient(app) as c:
    response = c.get("/static/vendor/vision_bundle.mjs")
    self.assertEqual(response.status_code, 200)
    self.assertEqual(response.headers["content-type"], "application/javascript")
    self.assertEqual(c.get("/static/vendor/wasm/vision_wasm_internal.wasm").headers["content-type"], "application/wasm")
    self.assertEqual(c.get("/static/app.js").headers["content-type"], "application/javascript")
  finally:
   mimetypes.add_type(original_mjs or "application/javascript", ".mjs")
   mimetypes.add_type(original_wasm or "application/wasm", ".wasm")
