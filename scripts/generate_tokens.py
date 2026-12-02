"""Request an expiring development token using the regular login endpoint."""

import argparse
import getpass
import json
import os
from urllib.error import HTTPError
from urllib.request import Request, urlopen

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("email")
args = parser.parse_args()
base_url = os.getenv("API_URL", "http://127.0.0.1:8000").rstrip("/")
request = Request(
    f"{base_url}/api/v1/auth/login",
    data=json.dumps({"email": args.email, "password": getpass.getpass()}).encode(),
    headers={"Content-Type": "application/json"},
    method="POST",
)
try:
    with urlopen(request, timeout=10) as response:
        print(json.load(response)["access_token"])
except HTTPError as exc:
    parser.exit(1, f"Đăng nhập thất bại (HTTP {exc.code})\n")
