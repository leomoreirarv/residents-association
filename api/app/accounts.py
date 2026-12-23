"""Add, list and remove the people who can log in.

    python -m app.accounts add ana --committee     (asks for the password)
    python -m app.accounts add house12             (a resident)
    python -m app.accounts list
    python -m app.accounts remove house12

"add" on a name that exists replaces its password and role.
"""

import argparse
import os
import re
import sys
from getpass import getpass

from app.adapters.auth.accounts import Accounts
from app.config import DEFAULT_DATABASE_PATH
from app.domain.user import Role, User

MIN_PASSWORD_LENGTH = 12


def account_name(value: str) -> str:
    name = value.lower()
    if not re.fullmatch(r"[a-z0-9][a-z0-9._-]{0,63}", name):
        raise argparse.ArgumentTypeError("use letters, digits, dots, - and _ only")
    return name


def ask_password(name: str) -> str:
    # getpass does not show what you type.
    password = getpass(f"Password for {name}: ")
    if len(password) < MIN_PASSWORD_LENGTH:
        sys.exit(f"The password needs at least {MIN_PASSWORD_LENGTH} characters.")
    if getpass("Again: ") != password:
        sys.exit("The passwords are not the same.")
    return password


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(prog="accounts")
    commands = parser.add_subparsers(dest="command", required=True)
    add = commands.add_parser("add")
    add.add_argument("name", type=account_name)
    add.add_argument("--committee", action="store_true", help="give committee access")
    commands.add_parser("remove").add_argument("name", type=account_name)
    commands.add_parser("list")
    args = parser.parse_args(argv)

    # Not Settings: this needs no API key.
    accounts = Accounts(os.environ.get("DATABASE_PATH", DEFAULT_DATABASE_PATH))
    if args.command == "add":
        user = User(args.name, Role.COMMITTEE if args.committee else Role.RESIDENT)
        accounts.save(user, ask_password(user.name))
        print(f"{user.name} can log in now ({user.role}).")
    elif args.command == "remove":
        if not accounts.remove(args.name):
            sys.exit(f"There is no account {args.name}.")
        print(f"{args.name} cannot log in any more.")
    else:
        for user in accounts.all():
            print(f"{user.role:<12}{user.name}")


if __name__ == "__main__":
    main()
