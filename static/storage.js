// This browser's own settings (localStorage, "jobdesk:" prefix, kept through the Jobpult rename so nothing is lost).
// A blocked or full storage never breaks a page: reads give null and writes are skipped.
export function store(key, value) {
  try {
    if (value === undefined) return localStorage.getItem("jobdesk:" + key);
    if (value === null) localStorage.removeItem("jobdesk:" + key);
    else localStorage.setItem("jobdesk:" + key, value);
  } catch (error) { return null; }
  return undefined;
}
