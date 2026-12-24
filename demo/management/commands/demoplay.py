"""デモ専用DBを準備して、デモプレイ用のサーバーを起動する。"""

import ipaddress
import socket

from django.conf import settings
from django.core.management import call_command
from django.core.management.base import BaseCommand, CommandError

from demo.data import reset_demo_data


def lan_address():
    """この PC がネットワークで使っている IPv4 アドレスを返す。なければ None。"""
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as probe:
        try:
            # UDP の connect は経路を選ぶだけで、何も送信しない。
            probe.connect(("192.0.2.1", 9))
        except OSError:
            return None
        return probe.getsockname()[0]


class Command(BaseCommand):
    help = "デモプレイ用のデータを準備して、ローカルのサーバーを起動します。"

    def add_arguments(self, parser):
        parser.add_argument("--port", type=int, default=8001)
        parser.add_argument("--no-serve", action="store_true", help="データの準備だけを行います。")
        parser.add_argument(
            "--lan", action="store_true",
            help="同じネットワークのスマートフォンや他の PC からも開けるようにします。",
        )

    def handle(self, *args, **options):
        if not getattr(settings, "DEMO_MODE", False):
            raise CommandError("--settings=config.settings_demo を指定してください。")

        address = None
        if options["lan"]:
            address = lan_address()
            # インターネットに直接つながるアドレスでは公開しない。
            ip = ipaddress.ip_address(address) if address else None
            if ip is None or ip.is_loopback or not ip.is_private:
                raise CommandError("家庭内や社内のネットワークに接続してから実行してください。")

        settings.DEMO_DIRECTORY.mkdir(parents=True, exist_ok=True)
        call_command("migrate", interactive=False, verbosity=0)
        reset_demo_data()
        self.stdout.write(self.style.SUCCESS("デモ用データを準備しました。"))
        if options["no_serve"]:
            return

        port = options["port"]
        self.stdout.write(f"ブラウザーで http://localhost:{port}/ を開いてください（停止は Ctrl+C）。")
        if not address:
            call_command("runserver", f"127.0.0.1:{port}", use_reloader=False)
            return

        # 他の端末に内部情報を見せないよう、デバッグ表示を切る。
        settings.DEBUG = False
        settings.ALLOWED_HOSTS = [*settings.ALLOWED_HOSTS, address]
        self.stdout.write(self.style.SUCCESS(f"スマートフォンや他の PC では http://{address}:{port}/ を開いてください。"))
        self.stdout.write(self.style.WARNING(
            "同じネットワークの人はだれでも開けます。紹介が終わったら Ctrl+C で停止してください。"
        ))
        # DEBUG を切っても、開発サーバーが CSS や JavaScript を返せるようにする。
        call_command("runserver", f"0.0.0.0:{port}", use_reloader=False, insecure_serving=True)
