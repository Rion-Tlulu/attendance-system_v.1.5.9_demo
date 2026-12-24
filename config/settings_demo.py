"""デモプレイ（自動操作の紹介）専用の設定。

起動方法：
    python manage.py demoplay --settings=config.settings_demo

- DB と採番台帳は .local/demo/ に置き、通常の db.sqlite3 には触れない。
- 画面右下の説明ガイドと自動操作は demo アプリが差し込む。通常の設定では読み込まれない。
- 手元や同じネットワーク内（demoplay --lan）での紹介専用。インターネットに公開する環境では使わないこと。
"""

import copy

from .settings import *  # noqa: F401,F403  共通設定を読み込み、以下でデモ用に上書きする
from .settings import BASE_DIR, DATABASES, INSTALLED_APPS, MIDDLEWARE

DEMO_MODE = True
DEBUG = True
ALLOWED_HOSTS = ["127.0.0.1", "localhost"]

DEMO_DIRECTORY = BASE_DIR / ".local" / "demo"
DEMO_DATABASE_PATH = DEMO_DIRECTORY / "demo.sqlite3"

DATABASES = copy.deepcopy(DATABASES)
DATABASES["default"]["NAME"] = DEMO_DATABASE_PATH
NUMBERING_LEDGER_PATH = DEMO_DIRECTORY / "numbering-ledger.json"

INSTALLED_APPS = [*INSTALLED_APPS, "demo"]
MIDDLEWARE = [*MIDDLEWARE, "demo.middleware.DemoPlayMiddleware"]
ROOT_URLCONF = "demo.urls"

# 通常の開発サーバーのログイン状態と混ざらないようにする。
SESSION_COOKIE_NAME = "demo_sessionid"
SESSION_COOKIE_SECURE = False
CSRF_COOKIE_SECURE = False
