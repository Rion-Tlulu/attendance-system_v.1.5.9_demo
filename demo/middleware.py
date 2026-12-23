"""画面の HTML に、デモプレイの説明ガイドと自動操作のスクリプトを差し込む。

既存のテンプレートを変更せずに済むよう、応答を作った後で追加する。
"""

from django.conf import settings
from django.templatetags.static import static
from django.utils.html import format_html, json_script

from .data import scenario_config


class DemoPlayMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)
        if (
            not getattr(settings, "DEMO_MODE", False)
            or response.streaming
            or response.has_header("Content-Disposition")
            or not response.get("Content-Type", "").startswith("text/html")
        ):
            return response

        tags = format_html(
            '<link rel="stylesheet" href="{}">{}<script src="{}" defer></script>',
            static("demo/demo.css"),
            json_script(scenario_config(), "demo-config"),
            static("demo/demo.js"),
        )
        response.content = response.content.replace(
            b"</head>", tags.encode(response.charset) + b"</head>", 1,
        )
        if response.has_header("Content-Length"):
            response["Content-Length"] = str(len(response.content))
        return response
