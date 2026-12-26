"""Approve, list and remove the people who can log in with Google.

    python -m app.accounts add ana@example.com --role chair_person
    python -m app.accounts add ben@example.com               (a resident)
    python -m app.accounts list
    python -m app.accounts remove ben@example.com

Roles: chair_person, treasurer, secretary, committee (no named post) and resident.
"add" on an address that is on the list changes its role.
"""

import argparse
import os
import re
import sys

from app.adapters.auth.accounts import Accounts
from app.config import DEFAULT_DATABASE_PATH
from app.domain.user import Role, User


def email_address(value: str) -> str:
    # Only catches typing mistakes. Google checks that the address is real.
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", value):
        raise argparse.ArgumentTypeError("this is not an email address")
    return value.lower()


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(prog="accounts")
    commands = parser.add_subparsers(dest="command", required=True)
    add = commands.add_parser("add")
    add.add_argument("email", type=email_address)
    role = add.add_mutually_exclusive_group()
    role.add_argument("--role", choices=[role.value for role in Role], default=Role.RESIDENT)
    role.add_argument(
        "--committee",
        dest="role",
        action="store_const",
        const=Role.COMMITTEE,
        help="the same as --role committee",
    )
    commands.add_parser("remove").add_argument("email", type=email_address)
    commands.add_parser("list")
    args = parser.parse_args(argv)

    # Not Settings: this needs no API key.
    accounts = Accounts(os.environ.get("DATABASE_PATH", DEFAULT_DATABASE_PATH))
    if args.command == "add":
        user = User(args.email, Role(args.role))
        accounts.save(user)
        print(f"{user.email} can log in ({user.role}).")
    elif args.command == "remove":
        if not accounts.remove(args.email):
            sys.exit(f"{args.email} is not on the list.")
        print(f"{args.email} cannot log in any more.")
    else:
        for user in accounts.all():
            print(f"{user.role:<14}{user.email}")


if __name__ == "__main__":
    main()
