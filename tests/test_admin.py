"""Administrators: separate accounts, created by scripts/create_admin.py, signing in with the emailed link and a
code from an authenticator app (core/totp.py). All addresses and keys here are fictional."""

import base64
import re
import unittest
from unittest.mock import patch

import db
import server
from core import totp
import test_server     # the module, not the class: a test class imported here would run its tests twice

SECRET = base64.b32encode(b"12345678901234567890").decode()     # RFC 6238 appendix B's SHA-1 key


class TotpTests(unittest.TestCase):
    def test_rfc_6238_test_vectors(self):
        # Appendix B, SHA-1, last six digits of the eight-digit values
        for seconds, expected in ((59, "287082"), (1111111109, "081804"), (1111111111, "050471"),
                                  (1234567890, "005924"), (2000000000, "279037")):
            self.assertEqual(totp.code_at(SECRET, seconds // 30), expected, seconds)

    def test_codes_are_accepted_one_step_either_side_and_nowhere_else(self):
        now = 1234567890
        step = now // 30
        for offset in (-1, 0, 1):
            self.assertEqual(totp.verify(SECRET, totp.code_at(SECRET, step + offset), now=now), step + offset)
        for offset in (-2, 2):
            self.assertIsNone(totp.verify(SECRET, totp.code_at(SECRET, step + offset), now=now))
        for bad in ("", "12345", "1234567", "abcdef", None):
            self.assertIsNone(totp.verify(SECRET, bad, now=now))
        self.assertEqual(totp.verify(SECRET, "005 924", now=now), step)        # spaces as the app shows them

    def test_new_secrets_are_random_base32_and_the_set_up_address_names_jobdesk(self):
        first, second = totp.new_secret(), totp.new_secret()
        self.assertNotEqual(first, second)
        self.assertRegex(first, r"^[A-Z2-7]{32}$")
        uri = totp.provisioning_uri(first, "admin@example.test")
        self.assertTrue(uri.startswith("otpauth://totp/Jobpult:admin@example.test?secret="))
        self.assertIn("issuer=Jobpult", uri)


class AdminAccountTests(unittest.TestCase):
    setUp_server = test_server.JobApiTests.setUp
    stop_server = test_server.JobApiTests.stop_server
    request = test_server.JobApiTests.request
    sign_in_by_link = test_server.JobApiTests.sign_in_by_link
    last_link_token = test_server.JobApiTests.last_link_token

    def setUp(self):
        self.setUp_server()
        self.secret = totp.new_secret()
        self.admin = db.create_admin("Admin@Example.org", "Admin Example", self.secret)

    def link_token(self, email):
        status, _ = self.request("POST", "/api/auth/link", {"email": email}, headers={"Cookie": ""})
        self.assertEqual(status, 200)
        return re.search(r"token=([\w-]+)", server.mailer.OUTBOX[-1]["text"]).group(1)

    def test_the_administrator_is_a_separate_account_with_no_cvs_or_applications(self):
        self.assertNotEqual(self.admin["id"], db.SYSTEM_USER)
        self.assertEqual((self.admin["email"], self.admin["is_admin"]), ("admin@example.org", 1))
        self.assertEqual(db.list_cvs(self.admin["id"]), [])
        self.assertEqual(db.list_applications(self.admin["id"]), [])
        with self.assertRaisesRegex(ValueError, "already has an account"):
            db.create_admin("admin@example.org", "Again", totp.new_secret())
        with self.assertRaisesRegex(ValueError, "already has an account"):
            db.create_admin("admin@example.test", "Taken by the test account", totp.new_secret())
        for bad_email, bad_secret in (("not-an-address", self.secret), ("new@example.org", ""),
                                      ("new@example.org", "not base32!")):
            with self.assertRaises(ValueError):
                db.create_admin(bad_email, "X", bad_secret)

    def test_the_link_alone_does_not_sign_an_administrator_in(self):
        token = self.link_token("admin@example.org")
        status, result, headers = self.request("POST", "/api/auth/verify", {"token": token},
                                               headers={"Cookie": ""}, include_headers=True)
        self.assertEqual(status, 200)
        self.assertTrue(result["needs_code"])
        self.assertNotIn("user", result)
        self.assertNotIn("Set-Cookie", headers)                        # no session before the code
        status, _ = self.request("POST", "/api/auth/code", {"ticket": result["ticket"], "code": "000000"},
                                 headers={"Cookie": ""})
        self.assertEqual(status, 400)

        code = totp.code_at(self.secret, totp.current_step())
        status, result2, headers = self.request("POST", "/api/auth/code", {"ticket": result["ticket"], "code": code},
                                                headers={"Cookie": ""}, include_headers=True)
        self.assertEqual(status, 200)
        self.assertTrue(result2["user"]["is_admin"])
        self.assertIn("jobdesk_session=", headers["Set-Cookie"])
        cookie = {"Cookie": headers["Set-Cookie"].split(";")[0]}
        status, state = self.request("GET", "/api/state", headers=cookie)
        self.assertEqual((status, state["user"]["email"]), (200, "admin@example.org"))

        # The ticket is used up, and the same code can't start another sign-in
        status, _ = self.request("POST", "/api/auth/code", {"ticket": result["ticket"], "code": code},
                                 headers={"Cookie": ""})
        self.assertEqual(status, 400)
        token = self.link_token("admin@example.org")
        _, again = self.request("POST", "/api/auth/verify", {"token": token}, headers={"Cookie": ""})
        status, error = self.request("POST", "/api/auth/code", {"ticket": again["ticket"], "code": code},
                                     headers={"Cookie": ""})
        self.assertEqual(status, 400)
        self.assertIn("didn't work", error["error"])

    def test_wrong_codes_use_up_the_ticket(self):
        token = self.link_token("admin@example.org")
        _, result = self.request("POST", "/api/auth/verify", {"token": token}, headers={"Cookie": ""})
        for _ in range(server.TOTP_ATTEMPTS):
            status, _ = self.request("POST", "/api/auth/code", {"ticket": result["ticket"], "code": "000000"},
                                     headers={"Cookie": ""})
            self.assertEqual(status, 400)
        code = totp.code_at(self.secret, totp.current_step())
        status, error = self.request("POST", "/api/auth/code", {"ticket": result["ticket"], "code": code},
                                     headers={"Cookie": ""})
        self.assertEqual(status, 429)
        self.assertIn("new link", error["error"])

    def test_expired_and_made_up_tickets_are_refused(self):
        for body in ({"ticket": "made-up", "code": "123456"}, {"ticket": 5, "code": "123456"}, [], {}):
            status, _ = self.request("POST", "/api/auth/code", body, headers={"Cookie": ""})
            self.assertEqual(status, 400, body)
        token = self.link_token("admin@example.org")
        _, result = self.request("POST", "/api/auth/verify", {"token": token}, headers={"Cookie": ""})
        with patch.object(server, "TOTP_TICKET_SECONDS", -1):
            ticket = server._new_totp_ticket(self.admin["id"])
        code = totp.code_at(self.secret, totp.current_step())
        status, error = self.request("POST", "/api/auth/code", {"ticket": ticket, "code": code}, headers={"Cookie": ""})
        self.assertEqual(status, 400)
        self.assertIn("expired", error["error"])

    def test_an_administrator_without_an_authenticator_cannot_sign_in(self):
        with db.connect() as conn:
            conn.execute("UPDATE users SET totp_secret='' WHERE id=?", (self.admin["id"],))
        token = self.link_token("admin@example.org")
        status, error = self.request("POST", "/api/auth/verify", {"token": token}, headers={"Cookie": ""})
        self.assertEqual(status, 403)
        self.assertIn("create_admin.py", error["error"])

    def test_members_still_sign_in_with_the_link_alone(self):
        member = self.sign_in_by_link("member@example.test", "Member Example")
        status, state = self.request("GET", "/api/state", headers=member)
        self.assertEqual((status, state["user"]["is_admin"]), (200, False))

    def test_admin_pages_follow_the_flag_not_an_address(self):
        member = self.sign_in_by_link("member@example.test", "Member Example")
        self.assertEqual(self.request("GET", "/api/admin/submissions", headers=member)[0], 403)
        with db.connect() as conn:                       # the same member, made an administrator by the flag only
            conn.execute("UPDATE users SET is_admin=1 WHERE email='member@example.test'")
        self.assertEqual(self.request("GET", "/api/admin/submissions", headers=member)[0], 200)

    def test_the_provision_admin_option_is_gone(self):
        self.assertFalse(hasattr(db, "provision_admin"))
        with patch.object(server.sys, "argv", ["server.py", "--provision-admin"]), \
                patch("builtins.print"), self.assertRaises(SystemExit):
            server.main()


if __name__ == "__main__":
    unittest.main()
