import base64
from binascii import crc_hqx
from io import BytesIO
import os
import re

import qrcode
from qrcode.image.svg import SvgPathFillImage


def configured_receiver():
    bank_bin = os.getenv("VIETQR_BANK_BIN", "").strip()
    account = os.getenv("VIETQR_ACCOUNT_NUMBER", "").strip()
    name = os.getenv("VIETQR_ACCOUNT_NAME", "").strip()
    if re.fullmatch(r"[0-9]{6}", bank_bin) and re.fullmatch(r"[0-9]{5,19}", account) and 2 <= len(name) <= 100:
        return {"bank_bin": bank_bin, "account_number": account, "account_name": name}
    return None


def tlv(field, value):
    return f"{field}{len(value):02d}{value}"


def payment_details(receiver, order_code, amount):
    beneficiary = tlv("00", receiver["bank_bin"]) + tlv("01", receiver["account_number"])
    merchant = tlv("00", "A000000727") + tlv("01", beneficiary) + tlv("02", "QRIBFTTA")
    payload = (
        tlv("00", "01") + tlv("01", "12") + tlv("38", merchant) + tlv("53", "704")
        + tlv("54", str(int(amount))) + tlv("58", "VN") + tlv("62", tlv("08", order_code)) + "6304"
    )
    payload += f"{crc_hqx(payload.encode('ascii'), 0xFFFF):04X}"
    qr = BytesIO()
    qrcode.make(payload, image_factory=SvgPathFillImage).save(qr)
    return {**receiver, "amount": amount, "reference": order_code,
            "qr_image": "data:image/svg+xml;base64," + base64.b64encode(qr.getvalue()).decode("ascii")}
