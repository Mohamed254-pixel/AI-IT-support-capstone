"""Shared vocabulary used by validation, storage, ingestion, and the API."""

from enum import StrEnum


class Category(StrEnum):
    VPN = "VPN"
    WIFI = "Wi-Fi"
    PASSWORD = "Password"
    EMAIL = "Email"
    SOFTWARE = "Software"
    HARDWARE = "Hardware"


class Priority(StrEnum):
    LOW = "Low"
    MEDIUM = "Medium"
    HIGH = "High"
    URGENT = "Urgent"


class TicketStatus(StrEnum):
    OPEN = "Open"
    IN_PROGRESS = "In progress"
    RESOLVED = "Resolved"
    ESCALATED = "Escalated"


class Role(StrEnum):
    EMPLOYEE = "Employee"
    SUPPORT = "Support"


class Severity(StrEnum):
    INFO = "Info"
    WARNING = "Warning"
    ERROR = "Error"


class Outcome(StrEnum):
    RESOLVED = "Resolved"
    NEEDS_HELP = "Needs help"


def assigned_team(category: Category) -> str:
    if category in (Category.VPN, Category.WIFI):
        return "Network Operations"
    if category == Category.PASSWORD:
        return "Identity & Access"
    if category in (Category.SOFTWARE, Category.HARDWARE):
        return "Endpoint Services"
    return "Service Desk"
