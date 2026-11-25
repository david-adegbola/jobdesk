#!/usr/bin/env python3
"""Create a Jobpult administrator account. Run it yourself, in a terminal; it asks for everything.

    python3 scripts/create_admin.py                                     # the database in JOBDESK_DATA (default data/)

On the server (as the jobdesk user, so the database keeps its owner):

    ssh -t <ssh-host> 'sudo -u jobdesk env JOBDESK_DATA=/srv/jobdesk/data python3 /srv/jobdesk/app/scripts/create_admin.py'

The administrator is a separate account: no CVs, no applications, and its email address must not belong to any
other account. There is no password. Signing in takes the emailed link and then a six-digit code from an
authenticator app (Aegis, Google Authenticator, 1Password, Bitwarden...). The app's set-up key is shown here once,
and the account is saved only after you type a code from the app, so a mistyped key can't lock you out. Nothing
is written anywhere except the database: no files, no logs.
"""

import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import db                 # noqa: E402
from core import totp     # noqa: E402

ATTEMPTS = 3


def ask(prompt):
    try:
        return input(prompt).strip()
    except EOFError:
        raise SystemExit("\nCancelled.")


def main():
    if not sys.stdin.isatty() or not sys.stdout.isatty():
        raise SystemExit("Run this in an interactive terminal (with ssh, add -t). It shows a secret key, so its "
                         "output must not go to a file or a log.")
    db.init()
    print(f"Jobpult administrator set-up. Database: {db.DB_FILE}\n")
    email = ask("Administrator email address (use one that has no Jobpult account): ").lower()
    if db.get_user_by_email(email):
        raise SystemExit("That address already has an account. Use a separate address for the administrator.")
    name = ask("Display name [Administrator]: ") or "Administrator"

    secret = totp.new_secret()
    grouped = " ".join(secret[i:i + 4] for i in range(0, len(secret), 4))
    print("\nAdd an account to your authenticator app. Choose 'enter a set-up key' (or scan a QR code made from")
    print("the address below on a device you trust). Type: time-based, 6 digits, every 30 seconds.\n")
    print(f"  Account:    Jobpult ({email})")
    print(f"  Set-up key: {grouped}")
    print(f"  Address:    {totp.provisioning_uri(secret, email)}\n")
    print("This key is shown only now. Anyone who has it can make codes, so don't save it in a file or screenshot.\n")

    for attempt in range(1, ATTEMPTS + 1):
        step = totp.verify(secret, ask("Enter the 6-digit code the app shows now: "))
        if step is not None:
            break
        print("That code doesn't match." + (" Check the key and your phone's clock, then try again."
                                             if attempt < ATTEMPTS else ""))
    else:
        raise SystemExit("No account was created. Remove the entry from your app and run this again.")

    try:
        user = db.create_admin(email, name, secret)
    except ValueError as error:
        raise SystemExit(f"No account was created: {error}")
    db.use_totp_step(user["id"], step)            # the code just typed can't be used again to sign in
    print(f"\nAdministrator account created for {user['email']} (account {user['id']}).")
    print("Sign in: enter this address on the sign-in page, open the emailed link, then enter a code from the app.")
    print("Clear this terminal's scrollback now (the set-up key is in it).")


if __name__ == "__main__":
    main()
