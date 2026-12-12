#!/usr/bin/env python3
"""复用 TypeScript 调用解析器，额外比对响应。支持 --openapi 文件、--json、--verbose。"""

import subprocess
import sys
from pathlib import Path

if __name__ == "__main__":
    validator = Path(__file__).with_name("validate-apis.mjs")
    sys.exit(subprocess.call(["node", str(validator), "--deep", *sys.argv[1:]]))
