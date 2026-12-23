"""デモ用の URL 設定。通常の URL に、デモデータの初期化を追加する。"""

from django.urls import path

from config.urls import urlpatterns as app_urlpatterns

from . import views

urlpatterns = [
    path("demo/reset/", views.reset, name="demo_reset"),
    *app_urlpatterns,
]
