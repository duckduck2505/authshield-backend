"""Show a code from a demo TOTP secret without storing the secret."""

from getpass import getpass
from binascii import Error

import pyotp


def main():
    secret = "".join(getpass("TOTP secret: ").split()).upper()
    try:
        if not secret:
            raise ValueError
        print(pyotp.TOTP(secret).now())
    except (ValueError, Error):
        raise SystemExit("Invalid TOTP secret") from None


if __name__ == "__main__":
    main()
