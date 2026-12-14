import argparse
from base64 import b64encode
from getpass import getpass
from pathlib import Path
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey


def main():
    parser = argparse.ArgumentParser(
        description="Generate and use an Ed25519 key for offline S3 signing"
    )
    subparsers = parser.add_subparsers(dest="command", required=True)
    generate = subparsers.add_parser("generate")
    generate.add_argument("private_pem")
    generate.add_argument("public_pem")
    sign = subparsers.add_parser("sign")
    sign.add_argument("private_pem")
    sign.add_argument("challenge_message")
    args = parser.parse_args()
    password = getpass("Private key passphrase: ").encode()
    if args.command == "generate":
        if len(password) < 12 or password != getpass("Repeat passphrase: ").encode():
            raise SystemExit("Passphrase mismatch or less than 12 characters.")
        private = Ed25519PrivateKey.generate()
        with Path(args.private_pem).open("xb") as output:
            output.write(
                private.private_bytes(
                    serialization.Encoding.PEM,
                    serialization.PrivateFormat.PKCS8,
                    serialization.BestAvailableEncryption(password),
                )
            )
        with Path(args.public_pem).open("xb") as output:
            output.write(
                private.public_key().public_bytes(
                    serialization.Encoding.PEM,
                    serialization.PublicFormat.SubjectPublicKeyInfo,
                )
            )
    else:
        private = serialization.load_pem_private_key(
            Path(args.private_pem).read_bytes(), password
        )
        print(b64encode(private.sign(args.challenge_message.encode())).decode())


if __name__ == "__main__":
    main()
