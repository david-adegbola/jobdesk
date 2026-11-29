import json
import tempfile
import unittest
from http.server import ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib import error, request

import auth
import db
import server


class OnboardingTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.old_db_file = db.DB_FILE
        db.DB_FILE = Path(self.tmp.name) / "test.db"
        db.init()
        self.httpd = ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
        self.port = self.httpd.server_address[1]
        self.thread = Thread(target=self.httpd.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self):
        self.httpd.shutdown()
        self.httpd.server_close()
        db.DB_FILE = self.old_db_file
        self.tmp.cleanup()

    def _cookie_for(self, user_id):
        token, _ = auth.new_session(user_id)
        return f"jobdesk_session={token}"

    def _req(self, path, cookie, body=None):
        data = json.dumps(body).encode("utf-8") if body is not None else None
        headers = {"Cookie": cookie}
        if data is not None:
            headers["Content-Type"] = "application/json"
            headers["Origin"] = f"http://127.0.0.1:{self.port}"
        req = request.Request(f"http://127.0.0.1:{self.port}{path}", data=data, headers=headers)
        try:
            with request.urlopen(req) as resp:
                return resp.status, json.loads(resp.read().decode("utf-8"))
        except error.HTTPError as err:
            return err.code, json.loads(err.read().decode("utf-8"))

    def test_new_member_needs_onboarding_can_resume_and_complete(self):
        uid = db.create_user("New Student", "student@example.test")
        cookie = self._cookie_for(uid)

        status, state = self._req("/api/state", cookie)
        self.assertEqual(status, 200)
        self.assertTrue(state["onboarding"]["needed"])
        self.assertEqual(state["onboarding"]["step"], 0)

        # Cannot complete before choosing fields and Finnish level
        status, err = self._req("/api/account/onboarding", cookie, {"complete": True})
        self.assertEqual(status, 400)
        self.assertEqual(err["code"], "onboarding.incomplete")

        # Save Finnish level and step 2 (resume point)
        status, ob = self._req("/api/account/onboarding", cookie, {"finnish_level": "basic", "step": 2})
        self.assertEqual(status, 200)
        self.assertTrue(ob["needed"])
        self.assertEqual(ob["step"], 2)

        # Save fields and goals
        status, ob = self._req("/api/account/onboarding", cookie, {
            "fields": ["it"],
            "goals": {"levels": ["internship"], "types": ["summer"], "modes": ["remote"], "region": "", "no_finnish": True},
            "step": 4,
        })
        self.assertEqual(status, 200)
        self.assertEqual(ob["step"], 4)
        self.assertEqual(ob["goals"]["types"], ["summer"])

        # Complete onboarding
        status, ob = self._req("/api/account/onboarding", cookie, {"complete": True})
        self.assertEqual(status, 200)
        self.assertFalse(ob["needed"])
        self.assertIsNotNone(ob["completed_at"])

        # Returning to /api/state reflects completed onboarding
        _, state = self._req("/api/state", cookie)
        self.assertFalse(state["onboarding"]["needed"])
        self.assertEqual(state["finnish_level"], "basic")
        self.assertEqual(state["user_fields"], ["it"])

    def test_admins_and_returning_members_bypass_onboarding(self):
        from core import totp
        admin = db.create_admin("admin@example.test", "Admin", totp.new_secret())
        _, admin_state = self._req("/api/state", self._cookie_for(admin["id"]))
        self.assertFalse(admin_state["onboarding"]["needed"])

        returning_id = db.create_user("Returning", "old@example.test")
        db.update_user_preferences(returning_id, {"fields": ["it"], "finnish_level": "intermediate"})
        _, ret_state = self._req("/api/state", self._cookie_for(returning_id))
        self.assertFalse(ret_state["onboarding"]["needed"])

    def test_validation_rejects_bad_step_and_goals(self):
        uid = db.create_user("Student", "bad@example.test")
        cookie = self._cookie_for(uid)

        status, err = self._req("/api/account/onboarding", cookie, {"step": 99})
        self.assertEqual(status, 400)
        self.assertEqual(err["code"], "onboarding.step")

        status, err = self._req("/api/account/onboarding", cookie, {"goals": {"modes": ["mars"]}})
        self.assertEqual(status, 400)
        self.assertEqual(err["code"], "onboarding.goals")

        status, ob = self._req("/api/account/onboarding", cookie, {"cv_reminder_dismissed": True})
        self.assertEqual(status, 200)
        self.assertTrue(ob["cv_reminder_dismissed"])


if __name__ == "__main__":
    unittest.main()
