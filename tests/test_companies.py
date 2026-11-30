import unittest
from datetime import date, timedelta

import db
import test_server


class SavedCompaniesApiTests(unittest.TestCase):
    setUp_server = test_server.JobApiTests.setUp
    stop_server = test_server.JobApiTests.stop_server
    request = test_server.JobApiTests.request

    def setUp(self):
        self.setUp_server()

    def test_saved_companies_crud_separate_from_saved_jobs_and_calendar_export(self):
        # Empty at start
        status, data = self.request("GET", "/api/companies")
        self.assertEqual(status, 200)
        self.assertEqual(data["companies"], [])
        self.assertEqual(data["statuses"], ["Interested", "Monitoring", "Ready to Apply", "Applied"])

        tomorrow = (date.today() + timedelta(days=1)).isoformat()
        yesterday = (date.today() - timedelta(days=1)).isoformat()

        # Save a company with zero open vacancies
        status, created = self.request("POST", "/api/companies", {
            "name": "Nordic Analytics Oy",
            "website_url": "nordicanalytics.fi",
            "careers_url": "https://nordicanalytics.fi/careers",
            "status": "Monitoring",
            "target_role": "Junior Data Analyst",
            "notes": "Great climate analytics team; check spring trainee openings.",
            "reminder_date": tomorrow,
            "reminder_note": "Check careers page for summer 2027 roles",
        })
        self.assertEqual(status, 200)
        self.assertTrue(created["created"])
        cid = created["company"]["id"]
        self.assertEqual(created["company"]["website_url"], "https://nordicanalytics.fi")
        self.assertEqual(created["company"]["status"], "Monitoring")
        self.assertFalse(created["company"]["reminder_due"])
        self.assertEqual(created["company"]["open_jobs_count"], 0)

        # Must remain strictly separate from saved jobs / applications
        self.assertEqual(db.list_applications(1), [])

        # Bookmarking the same company again (case-insensitive) is idempotent
        status, dup = self.request("POST", "/api/companies", {"name": "nordic analytics oy"})
        self.assertEqual(status, 200)
        self.assertFalse(dup["created"])
        self.assertEqual(dup["company"]["id"], cid)

        # Update status and due reminder date
        status, updated = self.request("POST", f"/api/companies/{cid}", {
            "status": "Ready to Apply",
            "reminder_date": yesterday,
        })
        self.assertEqual(status, 200)
        self.assertEqual(updated["company"]["status"], "Ready to Apply")
        self.assertTrue(updated["company"]["reminder_due"])

        # Upcoming company reminder appears in .ics calendar export
        status, _ = self.request("POST", f"/api/companies/{cid}", {"reminder_date": tomorrow})
        self.assertEqual(status, 200)
        status, cal = self.request("GET", "/api/calendar.ics")
        self.assertEqual(status, 200)
        self.assertIn(b"Nordic Analytics Oy", cal)

        # Appears in GDPR account export
        status, export = self.request("GET", "/api/account/export")
        self.assertEqual(status, 200)
        self.assertEqual(len(export["saved_companies"]), 1)
        self.assertEqual(export["saved_companies"][0]["name"], "Nordic Analytics Oy")

        # Validation rejects invalid status & invalid reminder date
        status, err = self.request("POST", f"/api/companies/{cid}", {"status": "InvalidStatus"})
        self.assertEqual((status, err["code"]), (400, "company.status"))
        status, err = self.request("POST", f"/api/companies/{cid}", {"reminder_date": "not-a-date"})
        self.assertEqual((status, err["code"]), (400, "company.date"))

        # Delete removes the bookmark cleanly
        status, deleted = self.request("POST", f"/api/companies/{cid}/delete", {})
        self.assertEqual((status, deleted["ok"]), (200, True))
        status, after = self.request("GET", "/api/companies")
        self.assertEqual(after["companies"], [])


if __name__ == "__main__":
    unittest.main()
