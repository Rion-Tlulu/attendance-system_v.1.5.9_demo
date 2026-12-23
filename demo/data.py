"""デモプレイ用の架空データ。デモを開始するたびに作り直す。

日付はすべて実行日を基準にするため、いつ実行しても同じ流れで紹介できる。
"""

import random
import uuid
from datetime import date, datetime, time, timedelta
from pathlib import Path

from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.hashers import make_password
from django.core.exceptions import ImproperlyConfigured
from django.core.management import call_command
from django.db import connection, transaction
from django.utils import timezone

from attendance.models import BreakInterval, ClockEvent, WorkSession
from management.models import Department, EmployeeNumberHistory
from management.numbering_ledger import export_snapshot

# デモ専用DBの中だけで使うパスワード。
DEMO_PASSWORD = "demo-pass-2026"

DEPARTMENTS = (("総務部", 1), ("経理部", 2), ("営業部", 3), ("開発部", 4))

# (社員番号, 姓, 名, 部署, 業務管理者)
EMPLOYEES = (
    ("10001", "鈴木", "一郎", "総務部", True),
    ("10002", "高橋", "美咲", "総務部", False),
    ("20001", "佐藤", "花子", "経理部", True),
    ("20002", "伊藤", "健", "経理部", False),
    ("30001", "山田", "太郎", "営業部", False),
    ("30002", "渡辺", "陽子", "営業部", False),
    ("40001", "中村", "翔", "開発部", False),
    ("40002", "小林", "未来", "開発部", False),
)

EMPLOYEE_NUMBER = "30001"       # 打刻と修正申請を行う一般社員
ADMIN_NUMBER = "20001"          # 承認・確定・社員登録を行う業務管理者
FINALIZE_NUMBER = "30002"       # 月次確定の対象
INCOMPLETE_NUMBER = "40002"     # 退勤の打刻がない社員（勤怠一覧の「未完了」）


def previous_workday(today):
    day = today - timedelta(days=1)
    while day.weekday() >= 5:
        day -= timedelta(days=1)
    return day


def previous_month_start(today):
    return (today.replace(day=1) - timedelta(days=1)).replace(day=1)


def scenario_config(today=None):
    """画面の自動操作（demo.js）が使う値。DB を読まずに組み立てる。"""

    today = today or timezone.localdate()
    names = {number: f"{last} {first}" for number, last, first, _, _ in EMPLOYEES}
    missing = previous_workday(today)

    def person(number):
        return {"number": number, "name": names[number]}

    return {
        "password": DEMO_PASSWORD,
        "employee": person(EMPLOYEE_NUMBER),
        "admin": person(ADMIN_NUMBER),
        "finalize": person(FINALIZE_NUMBER),
        "incomplete": person(INCOMPLETE_NUMBER),
        "newHire": {
            "lastName": "加藤",
            "firstName": "さくら",
            "department": "営業部",
            "hireDate": today.isoformat(),
        },
        "currentMonth": today.strftime("%Y-%m"),
        "previousMonth": previous_month_start(today).strftime("%Y-%m"),
        "missingDay": {
            "date": missing.isoformat(),
            "label": f"{missing.month}月{missing.day}日",
            "month": missing.strftime("%Y-%m"),
            "path": f"/employee/daily/{missing.year}/{missing.month}/{missing.day}/",
        },
    }


def ensure_demo_database():
    """全データを消す前に、接続先がデモ専用の場所であることを確認する。"""

    if not getattr(settings, "DEMO_MODE", False):
        raise ImproperlyConfigured("デモ用の設定（config.settings_demo）で実行してください。")

    database = Path(connection.settings_dict["NAME"]).resolve()
    ledger = Path(settings.NUMBERING_LEDGER_PATH).resolve()
    if database != Path(settings.DEMO_DATABASE_PATH).resolve():
        raise ImproperlyConfigured("接続先がデモ専用DBではないため、初期化を中止しました。")
    if ledger.parent != database.parent:
        raise ImproperlyConfigured("採番台帳がデモ専用の場所にないため、初期化を中止しました。")


def reset_demo_data():
    """デモ専用DBを空にして、紹介に使う状態を作り直す。"""

    ensure_demo_database()
    call_command("flush", interactive=False, verbosity=0)
    ledger = Path(settings.NUMBERING_LEDGER_PATH)
    ledger.unlink(missing_ok=True)
    with transaction.atomic():
        _create_data(timezone.localdate())
    export_snapshot(ledger)


def _create_data(today):
    departments = {
        name: Department.objects.create(name=name, code=code) for name, code in DEPARTMENTS
    }
    employees = _create_employees(today, departments)
    _create_attendance(today, employees)


def _create_employees(today, departments):
    Employee = get_user_model()
    password = make_password(DEMO_PASSWORD)
    hired = date(today.year - 2, 4, 1)
    employees = {}
    for number, last_name, first_name, department, is_admin in EMPLOYEES:
        employee = Employee(
            employee_number=number,
            last_name=last_name,
            first_name=first_name,
            password=password,
            is_business_admin=is_admin,
        )
        employee.department = department
        employee.hire_date = hired
        employee.save()
        EmployeeNumberHistory.objects.create(
            department=departments[department], employee=employee, employee_number=number,
        )
        employees[number] = employee
    return employees


def _at(day, hour, minute):
    return timezone.make_aware(datetime.combine(day, time(hour, minute)))


def _create_attendance(today, employees):
    """前月1日から前日までの平日の勤務を作る。当日分はデモの打刻で作られる。"""

    missing = previous_workday(today)
    day = previous_month_start(today)
    records = []  # (勤務, 休憩の時刻 または None)
    while day < today:
        if day.weekday() < 5:
            for number, employee in employees.items():
                # 打刻を忘れた日。デモの中で修正申請する。
                if day == missing and number == EMPLOYEE_NUMBER:
                    continue
                noise = random.Random(f"{number}-{day.isoformat()}")
                clock_in = _at(day, 8, noise.randint(45, 59))
                if day == missing and number == INCOMPLETE_NUMBER:
                    records.append((WorkSession(
                        employee=employee, work_date=day, clock_in_at=clock_in,
                        status=WorkSession.Status.WORKING,
                    ), None))
                    continue
                records.append((WorkSession(
                    employee=employee, work_date=day, clock_in_at=clock_in,
                    clock_out_at=_at(day, 18, noise.randint(0, 40)),
                    status=WorkSession.Status.COMPLETED,
                ), (_at(day, 12, 0), _at(day, 13, 0))))
        day += timedelta(days=1)

    WorkSession.objects.bulk_create([session for session, _ in records])

    breaks, events = [], []
    for session, rest in records:
        times = [(ClockEvent.Kind.CLOCK_IN, session.clock_in_at)]
        if rest:
            breaks.append(BreakInterval(work_session=session, started_at=rest[0], ended_at=rest[1]))
            times += [
                (ClockEvent.Kind.BREAK_START, rest[0]),
                (ClockEvent.Kind.BREAK_END, rest[1]),
                (ClockEvent.Kind.CLOCK_OUT, session.clock_out_at),
            ]
        events += [
            ClockEvent(work_session=session, kind=kind, recorded_at=at, operation_id=uuid.uuid4())
            for kind, at in times
        ]
    BreakInterval.objects.bulk_create(breaks)
    ClockEvent.objects.bulk_create(events)
