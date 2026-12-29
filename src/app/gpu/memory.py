"""Free memory on the graphics card, asked of the driver.

PyTorch can answer this too, but only by opening its own context on the card, which costs half a gigabyte and stays until
the program ends. The driver's library (NVML) costs nothing.
"""
from __future__ import annotations

import ctypes
import logging
import sys
import threading
from dataclasses import dataclass

logger = logging.getLogger(__name__)

GIB = 1024 ** 3


@dataclass(frozen=True)
class GpuMemory:
    free_gb: float
    total_gb: float


class _Memory(ctypes.Structure):
    _fields_ = [("total", ctypes.c_ulonglong), ("free", ctypes.c_ulonglong), ("used", ctypes.c_ulonglong)]


_mutex = threading.Lock()
_library: ctypes.CDLL | None = None
_missing = False


def _nvml() -> ctypes.CDLL | None:
    global _library, _missing
    with _mutex:
        if _library is not None or _missing:
            return _library
        try:
            library = ctypes.CDLL("nvml.dll" if sys.platform == "win32" else "libnvidia-ml.so.1")
            if library.nvmlInit_v2() != 0:
                raise OSError("NVML didn't start")
        except OSError:
            logger.info("No NVIDIA driver library; free GPU memory is unknown")
            _missing = True
            return None
        _library = library
        return library


def gpu_memory(device: int = 0) -> GpuMemory | None:
    """What is free on the card now, all programs counted; ``None`` without an NVIDIA card."""
    library = _nvml()
    if library is None:
        return None
    handle, memory = ctypes.c_void_p(), _Memory()
    if library.nvmlDeviceGetHandleByIndex_v2(ctypes.c_uint(device), ctypes.byref(handle)) != 0:
        return None
    if library.nvmlDeviceGetMemoryInfo(handle, ctypes.byref(memory)) != 0:
        return None
    return GpuMemory(free_gb=memory.free / GIB, total_gb=memory.total / GIB)


__all__ = ["GpuMemory", "gpu_memory"]
