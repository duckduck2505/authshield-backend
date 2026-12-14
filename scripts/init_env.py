from pathlib import Path
from secrets import token_urlsafe
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from base64 import urlsafe_b64encode


def main():
    root = Path(__file__).resolve().parents[1]
    template = (root / ".env.example").read_text(encoding="utf-8")
    keys = {
        name: token_urlsafe(48)
        for name in (
            "JWT_SECRET",
            "AUDIT_KEY",
            "PASSWORD_PEPPER",
            "POSTGRES_PASSWORD",
            "POSTGRES_APP_PASSWORD",
            "POSTGRES_AUDIT_PASSWORD",
        )
    }
    keys["ENCRYPTION_KEY"] = urlsafe_b64encode(
        AESGCM.generate_key(bit_length=256)
    ).decode()
    try:
        with Path(".env").open("x", encoding="utf-8") as target:
            target.write(
                "\n".join(
                    line + keys.get(line[:-1], "") if line.endswith("=") else line
                    for line in template.splitlines()
                )
                + "\n"
            )
    except FileExistsError:
        print(".env already exists. No changes made.")
        return
    print("Created .env with fresh local secrets.")


if __name__ == "__main__":
    main()
