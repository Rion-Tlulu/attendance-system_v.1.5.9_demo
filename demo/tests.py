"""デモプレイのデータ準備と画面への組み込みの確認。"""

from datetime import date

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.exceptions import ImproperlyConfigured
from django.db import connection
from django.test import TransactionTestCase, modify_settings, override_settings
from django.utils import timezone

from attendance.models import ClockEvent, WorkSession
from management.numbering_ledger import verify_snapshot
from management.services import finalize_month

from .data import (
    ADMIN_NUMBER, DEMO_PASSWORD, EMPLOYEE_NUMBER, EMPLOYEES, FINALIZE_NUMBER,
    previous_month_start, previous_workday, reset_demo_data, scenario_config,
)


@modify_settings(
    INSTALLED_APPS={"append": "demo"},
    MIDDLEWARE={"append": "demo.middleware.DemoPlayMiddleware"},
)
@override_settings(ROOT_URLCONF="demo.urls")
class DemoPlayTests(TransactionTestCase):
    def setUp(self):
        # テスト用DBをデモ専用DBとして扱う。
        override = override_settings(
            DEMO_MODE=True, DEMO_DATABASE_PATH=connection.settings_dict["NAME"],
        )
        override.enable()
        self.addCleanup(override.disable)

    def employee(self, number):
        return get_user_model().objects.get(employee_number=number)

    def test_reset_can_be_repeated_and_prepares_the_scenario(self):
        reset_demo_data()
        employee = self.employee(EMPLOYEE_NUMBER)
        ClockEvent.objects.filter(work_session__employee=employee).first().delete()
        reset_demo_data()

        employee = self.employee(EMPLOYEE_NUMBER)
        today = timezone.localdate()
        self.assertEqual(get_user_model().objects.count(), len(EMPLOYEES))
        self.assertTrue(employee.check_password(DEMO_PASSWORD))
        self.assertFalse(WorkSession.objects.filter(work_date=today).exists())
        self.assertFalse(employee.work_sessions.filter(work_date=previous_workday(today)).exists())
        # 打刻を妨げる「勤務中」は、デモで打刻する社員にはない。
        self.assertFalse(employee.work_sessions.exclude(status=WorkSession.Status.COMPLETED).exists())
        verify_snapshot(settings.NUMBERING_LEDGER_PATH)

    def test_previous_month_can_be_finalized(self):
        reset_demo_data()
        closing = finalize_month(
            manager_id=self.employee(ADMIN_NUMBER).pk,
            employee_id=self.employee(FINALIZE_NUMBER).pk,
            target_month=previous_month_start(timezone.localdate()),
            checked_no_record=True,
        )
        self.assertEqual(closing.status, "finalized")

    def test_reset_is_refused_for_other_database(self):
        reset_demo_data()
        with override_settings(DEMO_DATABASE_PATH=settings.BASE_DIR / "db.sqlite3"):
            with self.assertRaises(ImproperlyConfigured):
                reset_demo_data()
        self.assertEqual(get_user_model().objects.count(), len(EMPLOYEES))

    def test_reset_requires_demo_header(self):
        self.assertEqual(self.client.post("/demo/reset/").status_code, 403)
        self.assertEqual(self.client.get("/demo/reset/").status_code, 405)
        self.assertEqual(get_user_model().objects.count(), 0)
        response = self.client.post("/demo/reset/", headers={"X-Demo-Play": "1"})
        self.assertEqual(response.json(), {"ok": True})
        self.assertEqual(get_user_model().objects.count(), len(EMPLOYEES))

    def test_guide_is_added_to_pages_only_in_demo_mode(self):
        self.assertContains(self.client.get("/accounts/login/"), "demo/demo.js")
        with override_settings(DEMO_MODE=False):
            self.assertNotContains(self.client.get("/accounts/login/"), "demo/demo.js")

    def test_scenario_uses_previous_workday(self):
        config = scenario_config(date(2027, 3, 1))  # 月曜日
        self.assertEqual(config["missingDay"]["date"], "2027-02-26")
        self.assertEqual(config["previousMonth"], "2027-02")
        self.assertEqual(config["missingDay"]["path"], "/employee/daily/2027/2/26/")
