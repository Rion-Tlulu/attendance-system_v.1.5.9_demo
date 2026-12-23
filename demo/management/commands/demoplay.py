"""デモ専用DBを準備して、デモプレイ用のサーバーを起動する。"""

from django.conf import settings
from django.core.management import call_command
from django.core.management.base import BaseCommand, CommandError

from demo.data import reset_demo_data


class Command(BaseCommand):
    help = "デモプレイ用のデータを準備して、ローカルのサーバーを起動します。"

    def add_arguments(self, parser):
        parser.add_argument("--port", type=int, default=8001)
        parser.add_argument("--no-serve", action="store_true", help="データの準備だけを行います。")

    def handle(self, *args, **options):
        if not getattr(settings, "DEMO_MODE", False):
            raise CommandError("--settings=config.settings_demo を指定してください。")

        settings.DEMO_DIRECTORY.mkdir(parents=True, exist_ok=True)
        call_command("migrate", interactive=False, verbosity=0)
        reset_demo_data()
        self.stdout.write(self.style.SUCCESS("デモ用データを準備しました。"))
        if options["no_serve"]:
            return

        port = options["port"]
        self.stdout.write(f"ブラウザーで http://localhost:{port}/ を開いてください（停止は Ctrl+C）。")
        call_command("runserver", f"127.0.0.1:{port}", use_reloader=False)
