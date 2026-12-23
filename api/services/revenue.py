"""Shop transaction & revenue aggregation service (IST day/month/year breakdown + ledger)."""
import csv
import io
from datetime import date, datetime, timedelta, timezone
from typing import Literal

from fastapi import HTTPException
from sqlalchemy import String, cast, func, or_, select
from sqlalchemy.orm import Session

from ..models import Order, Payment, now

IST = timezone(timedelta(hours=5, minutes=30))
CASH_REVENUE_STATUSES = ("QUEUED", "PRINTING", "SENT_TO_PRINTER", "COLLECTED", "NEEDS_REVIEW")
EXCLUDED_STATUSES = ("PENDING_PAYMENT", "CANCELLED", "EXPIRED")

Granularity = Literal["day", "month", "year"]
MethodFilter = Literal["all", "cash", "online", "refunded", "pending_cash"]

_MONTH_NAMES = (
    "",
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
)


def classify_order(paid: bool, status: str) -> str:
    """Classify an order into online, cash, refunded, pending_cash, or unpaid."""
    if paid:
        return "refunded" if status == "REFUNDED" else "online"
    if status in CASH_REVENUE_STATUSES:
        return "cash"
    if status == "NEEDS_APPROVAL":
        return "pending_cash"
    return "unpaid"


def empty_bucket() -> dict:
    """Return a zeroed revenue & order counter dictionary (amounts in paise)."""
    return {
        "total_amount": 0,
        "total_orders": 0,
        "cash_amount": 0,
        "cash_orders": 0,
        "online_amount": 0,
        "online_orders": 0,
        "refunded_amount": 0,
        "refunded_orders": 0,
        "pending_cash_amount": 0,
        "pending_cash_orders": 0,
        "bw_amount": 0,
        "color_amount": 0,
        "total_pages": 0,
        "total_copies": 0,
    }


def add_to_bucket(
    bucket: dict,
    *,
    kind: str,
    mode: str,
    count: int,
    amount: int,
    total_pages: int,
    total_copies: int,
) -> None:
    """Accumulate grouped order metrics into a revenue bucket."""
    if kind == "online":
        bucket["online_amount"] += amount
        bucket["online_orders"] += count
        bucket["total_amount"] += amount
        bucket["total_orders"] += count
    elif kind == "cash":
        bucket["cash_amount"] += amount
        bucket["cash_orders"] += count
        bucket["total_amount"] += amount
        bucket["total_orders"] += count
    elif kind == "refunded":
        bucket["refunded_amount"] += amount
        bucket["refunded_orders"] += count
    elif kind == "pending_cash":
        bucket["pending_cash_amount"] += amount
        bucket["pending_cash_orders"] += count

    if kind in ("online", "cash"):
        if mode == "color":
            bucket["color_amount"] += amount
        else:
            bucket["bw_amount"] += amount
        bucket["total_pages"] += total_pages
        bucket["total_copies"] += total_copies


def format_period_label(key: str, granularity: Granularity) -> str:
    """Format YYYY-MM-DD / YYYY-MM / YYYY into a readable IST label."""
    if granularity == "year":
        return key
    if granularity == "month":
        year, month = key.split("-")
        return f"{_MONTH_NAMES[int(month)]} {year}"
    year, month, day = key.split("-")
    return f"{int(day)} {_MONTH_NAMES[int(month)]} {year}"


def period_key_from_day(day_key: str, granularity: Granularity) -> str:
    if granularity == "year":
        return day_key[:4]
    if granularity == "month":
        return day_key[:7]
    return day_key


def ist_day_range_utc(from_date: date | None, to_date: date | None) -> tuple[datetime | None, datetime | None]:
    """Convert inclusive IST dates into [start_utc, end_utc) bounds."""
    if from_date and to_date and from_date > to_date:
        raise HTTPException(400, "from_date cannot be after to_date")
    start_utc = (
        datetime(from_date.year, from_date.month, from_date.day, tzinfo=IST).astimezone(timezone.utc)
        if from_date
        else None
    )
    end_utc = (
        (datetime(to_date.year, to_date.month, to_date.day, tzinfo=IST) + timedelta(days=1)).astimezone(timezone.utc)
        if to_date
        else None
    )
    return start_utc, end_utc


def summarize_daily_rows(
    daily_rows: list[tuple[str, bool, str, str, int, int, int, int]],
    *,
    granularity: Granularity = "day",
    from_date: date | None = None,
    to_date: date | None = None,
    today_ist: date | None = None,
) -> dict:
    """Compute calendar snapshots, filtered summary, and period breakdown from IST-day aggregates."""
    ref_today = today_ist or now().astimezone(IST).date()
    today_key = ref_today.strftime("%Y-%m-%d")
    month_key = ref_today.strftime("%Y-%m")
    year_key = ref_today.strftime("%Y")

    from_str = from_date.strftime("%Y-%m-%d") if from_date else None
    to_str = to_date.strftime("%Y-%m-%d") if to_date else None

    cal_today = empty_bucket()
    cal_month = empty_bucket()
    cal_year = empty_bucket()
    cal_all = empty_bucket()
    filtered = empty_bucket()
    periods: dict[str, dict] = {}

    for day_key, paid, status, mode, count, amount, pages, copies in daily_rows:
        kind = classify_order(bool(paid), status)
        if kind == "unpaid":
            continue
        amt = int(amount or 0)
        cnt = int(count or 0)
        pgs = int(pages or 0)
        cps = int(copies or 0)

        add_to_bucket(cal_all, kind=kind, mode=mode, count=cnt, amount=amt, total_pages=pgs, total_copies=cps)
        if day_key == today_key:
            add_to_bucket(cal_today, kind=kind, mode=mode, count=cnt, amount=amt, total_pages=pgs, total_copies=cps)
        if day_key[:7] == month_key:
            add_to_bucket(cal_month, kind=kind, mode=mode, count=cnt, amount=amt, total_pages=pgs, total_copies=cps)
        if day_key[:4] == year_key:
            add_to_bucket(cal_year, kind=kind, mode=mode, count=cnt, amount=amt, total_pages=pgs, total_copies=cps)

        if from_str and day_key < from_str:
            continue
        if to_str and day_key > to_str:
            continue

        add_to_bucket(filtered, kind=kind, mode=mode, count=cnt, amount=amt, total_pages=pgs, total_copies=cps)

        if kind in ("online", "cash", "refunded"):
            pkey = period_key_from_day(day_key, granularity)
            pb = periods.get(pkey)
            if pb is None:
                pb = empty_bucket()
                pb["key"] = pkey
                pb["label"] = format_period_label(pkey, granularity)
                periods[pkey] = pb
            add_to_bucket(pb, kind=kind, mode=mode, count=cnt, amount=amt, total_pages=pgs, total_copies=cps)

    breakdown = [periods[k] for k in sorted(periods.keys(), reverse=True)]
    return {
        "calendar": {
            "today": cal_today,
            "this_month": cal_month,
            "this_year": cal_year,
            "all_time": cal_all,
        },
        "filtered": filtered,
        "breakdown": breakdown,
    }


def _method_condition(method: MethodFilter):
    if method == "online":
        return (Order.paid.is_(True)) & (Order.status != "REFUNDED")
    if method == "cash":
        return (Order.paid.is_(False)) & (Order.status.in_(CASH_REVENUE_STATUSES))
    if method == "refunded":
        return (Order.paid.is_(True)) & (Order.status == "REFUNDED")
    if method == "pending_cash":
        return (Order.paid.is_(False)) & (Order.status == "NEEDS_APPROVAL")
    return or_(
        Order.paid.is_(True),
        Order.status.in_(CASH_REVENUE_STATUSES),
    )


def _transaction_filters(
    shop_id,
    *,
    method: MethodFilter,
    from_date: date | None,
    to_date: date | None,
    q: str,
) -> list:
    start_utc, end_utc = ist_day_range_utc(from_date, to_date)
    conds = [Order.shop_id == shop_id, _method_condition(method)]
    if start_utc:
        conds.append(Order.created_at >= start_utc)
    if end_utc:
        conds.append(Order.created_at < end_utc)
    needle = (q or "").strip()
    if needle:
        like = f"%{needle}%"
        conds.append(
            or_(
                Order.file_name.ilike(like),
                cast(Order.id, String).ilike(like),
                Order.rzp_order_id.ilike(like),
                Order.cf_order_id.ilike(like),
                select(Payment.id)
                .where(
                    Payment.order_id == Order.id,
                    or_(
                        Payment.provider_payment_id.ilike(like),
                        Payment.rzp_payment_id.ilike(like),
                    ),
                )
                .exists(),
            )
        )
    return conds


def _format_transactions(db: Session, rows: list) -> list[dict]:
    order_ids = [r.id for r in rows]
    payment_by_order: dict = {}
    if order_ids:
        pays = db.scalars(select(Payment).where(Payment.order_id.in_(order_ids)).order_by(Payment.created_at.desc())).all()
        for p in pays:
            payment_by_order.setdefault(p.order_id, p)

    items = []
    for r in rows:
        kind = classify_order(bool(r.paid), r.status)
        pay = payment_by_order.get(r.id)
        if r.paid:
            provider = (pay.provider if pay else None) or r.payment_provider or "online"
            payment_id = (pay.provider_payment_id or pay.rzp_payment_id) if pay else None
        else:
            provider = "cash"
            payment_id = None
        created_ist = r.created_at.astimezone(IST)
        items.append(
            {
                "id": str(r.id),
                "created_at": r.created_at.isoformat(),
                "date_ist": created_ist.strftime("%Y-%m-%d"),
                "method": kind,
                "provider": provider,
                "payment_id": payment_id,
                "amount": r.amount,
                "status": r.status,
                "mode": r.mode,
                "pages": r.pages,
                "copies": r.copies,
                "file_name": r.file_name,
            }
        )
    return items


def get_revenue_dashboard(
    db: Session,
    shop_id,
    *,
    granularity: Granularity = "day",
    method: MethodFilter = "all",
    from_date: date | None = None,
    to_date: date | None = None,
    q: str = "",
    limit: int = 100,
    offset: int = 0,
) -> dict:
    """Query IST-grouped revenue summaries and paginated transactions for a shop."""
    ist_day_expr = func.to_char(func.timezone("Asia/Kolkata", Order.created_at), "YYYY-MM-DD")
    daily_rows = db.execute(
        select(
            ist_day_expr.label("day_key"),
            Order.paid,
            Order.status,
            Order.mode,
            func.count(Order.id),
            func.coalesce(func.sum(Order.amount), 0),
            func.coalesce(func.sum(Order.pages * Order.copies), 0),
            func.coalesce(func.sum(Order.copies), 0),
        )
        .where(Order.shop_id == shop_id, Order.status.notin_(EXCLUDED_STATUSES))
        .group_by(ist_day_expr, Order.paid, Order.status, Order.mode)
    ).all()

    summary = summarize_daily_rows(
        daily_rows,
        granularity=granularity,
        from_date=from_date,
        to_date=to_date,
    )

    conds = _transaction_filters(shop_id, method=method, from_date=from_date, to_date=to_date, q=q)
    total_transactions = db.scalar(select(func.count(Order.id)).where(*conds)) or 0
    tx_rows = db.execute(
        select(
            Order.id,
            Order.created_at,
            Order.status,
            Order.paid,
            Order.amount,
            Order.mode,
            Order.pages,
            Order.copies,
            Order.file_name,
            Order.payment_provider,
        )
        .where(*conds)
        .order_by(Order.created_at.desc())
        .limit(limit)
        .offset(offset)
    ).all()

    return {
        "granularity": granularity,
        "from_date": from_date.isoformat() if from_date else None,
        "to_date": to_date.isoformat() if to_date else None,
        "method": method,
        **summary,
        "total_transactions": int(total_transactions),
        "limit": limit,
        "offset": offset,
        "transactions": _format_transactions(db, tx_rows),
    }


def _safe_csv_cell(val: str | None) -> str:
    s = str(val or "")
    if s and s[0] in ("=", "+", "-", "@", "\t", "\r"):
        return "'" + s
    return s


def export_transactions_csv(
    db: Session,
    shop_id,
    *,
    method: MethodFilter = "all",
    from_date: date | None = None,
    to_date: date | None = None,
    q: str = "",
) -> str:
    """Export filtered shop transactions as an IST-timestamped CSV string."""
    conds = _transaction_filters(shop_id, method=method, from_date=from_date, to_date=to_date, q=q)
    rows = db.execute(
        select(
            Order.id,
            Order.created_at,
            Order.status,
            Order.paid,
            Order.amount,
            Order.mode,
            Order.pages,
            Order.copies,
            Order.file_name,
            Order.payment_provider,
        )
        .where(*conds)
        .order_by(Order.created_at.desc())
        .limit(10000)
    ).all()
    items = _format_transactions(db, rows)

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "Order ID",
            "Date (IST)",
            "Time (IST)",
            "Payment Method",
            "Provider",
            "Payment ID",
            "Order Status",
            "Print Mode",
            "Pages",
            "Copies",
            "Amount (INR)",
            "File Name",
        ]
    )
    for item in items:
        dt_ist = datetime.fromisoformat(item["created_at"]).astimezone(IST)
        writer.writerow(
            [
                item["id"],
                dt_ist.strftime("%Y-%m-%d"),
                dt_ist.strftime("%H:%M:%S"),
                item["method"].upper(),
                item["provider"] or "",
                item["payment_id"] or "",
                item["status"],
                "Colour" if item["mode"] == "color" else "B&W",
                item["pages"],
                item["copies"],
                f"{item['amount'] / 100:.2f}",
                _safe_csv_cell(item["file_name"]),
            ]
        )
    return buf.getvalue()
