from django.conf import settings
from django.contrib.auth import logout
from django.http import Http404, HttpResponseForbidden, JsonResponse
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_POST

from .data import reset_demo_data


# 独自ヘッダーは別のサイトからは付けて送れないため、CSRF トークンの代わりに確認する。
@csrf_exempt
@never_cache
@require_POST
def reset(request):
    """デモの開始前にログアウトし、デモ専用DBを初期状態に戻す。"""

    if not getattr(settings, "DEMO_MODE", False):
        raise Http404
    if request.headers.get("X-Demo-Play") != "1":
        return HttpResponseForbidden("デモプレイの画面から実行してください。")
    logout(request)
    reset_demo_data()
    return JsonResponse({"ok": True})
