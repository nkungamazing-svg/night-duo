"""อ่านภาพ PNG จาก stdin ด้วย OpenThai OCR แล้วส่งผล JSON กลับทาง stdout"""
from __future__ import annotations

import json
import sys
from pathlib import Path


def main() -> int:
    if len(sys.argv) != 2:
        print(json.dumps({"error": "ต้องระบุโฟลเดอร์โมเดล"}, ensure_ascii=False))
        return 2
    try:
        from runtime.line_engine import LineOCR

        image_bytes = sys.stdin.buffer.read(32 * 1024 * 1024 + 1)
        if not image_bytes or len(image_bytes) > 32 * 1024 * 1024:
            raise ValueError("ขนาดภาพไม่ถูกต้อง")
        engine = LineOCR(Path(sys.argv[1]), threads=1)
        result = engine.read(image_bytes)
        response = {
            "text": result.get("text", ""),
            "lines": result.get("lines", []),
            "timing": result.get("timing", {}),
        }
        print(json.dumps(response, ensure_ascii=False, separators=(",", ":")))
        return 0
    except Exception as error:  # ส่งเฉพาะชนิดข้อผิดพลาด ไม่เปิดเผยข้อมูลจากภาพ
        print(json.dumps({"error": type(error).__name__}, ensure_ascii=False))
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
