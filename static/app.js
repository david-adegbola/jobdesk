// Jobpult entry point: load the pages (each registers itself, in nav order), then start.
import { start } from "./core.js";
import "./pages/dashboard.js";
import "./pages/discover.js";
import "./pages/jobs.js";
import "./pages/companies.js";
import "./pages/prepare.js";
import "./pages/shortlist.js";
import "./pages/draft.js";
import "./pages/tracker.js";
import "./pages/study.js";
import "./pages/cvs.js";
import "./pages/cv_studio.js";
import "./pages/account.js";
import "./pages/onboarding.js";

start();
