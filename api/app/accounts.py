"""Manage the people who can log in with Google. Admins can also do this on the People page.

    python -m app.accounts add ana@example.com --role chair_person
    python -m app.accounts add ben@example.com               (a resident)
    python -m app.accounts admin ana@example.com             (sees all tickets, manages members)
    python -m app.accounts admin ana@example.com --off
    python -m app.accounts list
    python -m app.accounts remove ben@example.com

Roles: chair_person, treasurer, secretary and resident.
"add" with --role on an address that is on the list changes its role. Without --role, a new
address is a resident, and an address that is on the list keeps its role. "add" never changes
who is an admin.
Only this command can make somebody an admin.
"""

import argparse
import os
import sys

from app.adapters.auth.accounts import Accounts
from app.config import DEFAULT_DATABASE_PATH
from app.domain.errors import InvalidEmail
from app.domain.user import Role, User, clean_email

ROLE_HELP = "without it, a new address is a resident, and a known address keeps its role"


def email_address(value: str) -> str:
    try:
        return clean_email(value)
    except InvalidEmail as error:
        raise argparse.ArgumentTypeError(str(error)) from None


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(prog="accounts")
    commands = parser.add_subparsers(dest="command", required=True)
    add = commands.add_parser("add")
    add.add_argument("email", type=email_address)
    add.add_argument("--role", choices=[role.value for role in Role], help=ROLE_HELP)
    admin = commands.add_parser("admin")
    admin.add_argument("email", type=email_address)
    admin.add_argument("--off", action="store_true", help="take the admin permission away")
    commands.add_parser("remove").add_argument("email", type=email_address)
    commands.add_parser("list")
    args = parser.parse_args(argv)

    # Not Settings: this needs no API key.
    accounts = Accounts(os.environ.get("DATABASE_PATH", DEFAULT_DATABASE_PATH))
    if args.command == "add":
        if args.role:
            accounts.save(User(args.email, Role(args.role)))
        else:
            accounts.add(args.email, Role.RESIDENT)
        user = next(user for user in accounts.all() if user.email == args.email)
        print(f"{user.email} can log in ({user.role}).")
    elif args.command == "admin":
        if not accounts.set_admin(args.email, not args.off):
            sys.exit(f"{args.email} is not on the list. Add it first.")
        print(f"{args.email} is {'not an admin any more' if args.off else 'an admin'}.")
    elif args.command == "remove":
        if not accounts.remove(args.email):
            sys.exit(f"{args.email} is not on the list.")
        print(f"{args.email} cannot log in any more.")
    else:
        for user in accounts.all():
            print(f"{user.role:<14}{'admin' if user.is_admin else '':<7}{user.email}")


if __name__ == "__main__":
    main()
