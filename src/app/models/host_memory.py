"""Host memory a model load can still use.

On Windows that is the commit charge left (physical memory plus the page file):
a load past it fails with "the paging file is too small" (os error 1455) or
crashes, and on the way it starves every other process. Elsewhere it is the
memory the kernel reports as available plus free swap.
"""
from __future__ import annotations

import logging
import os
import shutil
import sys

logger = logging.getLogger(__name__)


def _windows_status() -> tuple[int, int, int, int] | None:
    """Free physical memory, free commit, all physical memory and the commit limit, in bytes."""
    import ctypes
    from ctypes import wintypes

    class MemoryStatus(ctypes.Structure):
        _fields_ = [("dwLength", wintypes.DWORD), ("dwMemoryLoad", wintypes.DWORD),
                    ("ullTotalPhys", ctypes.c_ulonglong), ("ullAvailPhys", ctypes.c_ulonglong),
                    ("ullTotalPageFile", ctypes.c_ulonglong), ("ullAvailPageFile", ctypes.c_ulonglong),
                    ("ullTotalVirtual", ctypes.c_ulonglong), ("ullAvailVirtual", ctypes.c_ulonglong),
                    ("ullAvailExtendedVirtual", ctypes.c_ulonglong)]

    status = MemoryStatus()
    status.dwLength = ctypes.sizeof(MemoryStatus)
    if not ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(status)):
        return None
    return (int(status.ullAvailPhys), int(status.ullAvailPageFile), int(status.ullTotalPhys),
            int(status.ullTotalPageFile))


def _page_file_growth(allocated: int) -> int:
    """Bytes the page file may still grow by, from the size the owner set for it.

    Windows' free commit counts the page file as large as it is now and enlarges it when commit runs low. A size that
    Windows manages itself has no known end and counts as none.
    """
    import winreg

    where = r"SYSTEM\CurrentControlSet\Control\Session Manager\Memory Management"
    with winreg.OpenKey(winreg.HKEY_LOCAL_MACHINE, where) as key:
        files, _kind = winreg.QueryValueEx(key, "PagingFiles")
    if len(files) != 1:
        return 0
    path, _smallest, largest = str(files[0]).rsplit(" ", 2)
    growth = max(0, int(largest) * 1024 ** 2 - allocated)
    # Leave the disk 10 GB: a full system disk is worse than a refused load.
    return min(growth, max(0, shutil.disk_usage(os.path.dirname(path)).free - 10 * 1024 ** 3))


def _linux_values() -> dict[str, int] | None:
    if not os.path.exists("/proc/meminfo"):
        return None
    values: dict[str, int] = {}
    with open("/proc/meminfo", encoding="ascii") as handle:
        for line in handle:
            name, _, rest = line.partition(":")
            values[name] = int(rest.split()[0]) * 1024
    return values


def available_commit_bytes() -> int | None:
    """Bytes of commit (Windows) or available memory plus free swap left now; None when unknown."""
    try:
        if sys.platform == "win32":
            status = _windows_status()
            return None if status is None else status[1]
        values = _linux_values()
        return None if values is None else values.get("MemAvailable", 0) + values.get("SwapFree", 0)
    except Exception:
        logger.debug("Host memory query failed", exc_info=True)
    return None


def commit_with_growth_bytes() -> int | None:
    """Commit left when Windows has enlarged the page file as far as it may; elsewhere the commit left now."""
    now = available_commit_bytes()
    if now is None or sys.platform != "win32":
        return now
    try:
        status = _windows_status()
        return now if status is None else now + _page_file_growth(max(0, status[3] - status[2]))
    except (OSError, ValueError):
        logger.debug("The page file's largest size can't be read", exc_info=True)
        return now


def available_ram_bytes() -> int | None:
    """Bytes of physical memory free now; None when unknown."""
    try:
        if sys.platform == "win32":
            status = _windows_status()
            return None if status is None else status[0]
        values = _linux_values()
        return None if values is None else values.get("MemAvailable", 0)
    except Exception:
        logger.debug("Host memory query failed", exc_info=True)
    return None


__all__ = ["available_commit_bytes", "available_ram_bytes", "commit_with_growth_bytes"]
