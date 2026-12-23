import ctypes as C
import sys

X = C.CDLL("libX11.so.6")
Xi = C.CDLL("libXi.so.6")
X.XOpenDisplay.restype = C.c_void_p
X.XOpenDisplay.argtypes = [C.c_char_p]


class DeviceInfo(C.Structure):
    _fields_ = [
        ("deviceid", C.c_int),
        ("name", C.c_char_p),
        ("use", C.c_int),
        ("attachment", C.c_int),
        ("enabled", C.c_int),
        ("num_classes", C.c_int),
        ("classes", C.c_void_p),
    ]


Xi.XIQueryDevice.argtypes = [C.c_void_p, C.c_int, C.POINTER(C.c_int)]
Xi.XIQueryDevice.restype = C.POINTER(DeviceInfo)

display = X.XOpenDisplay(None)
if not display:
    sys.exit("cannot open DISPLAY")

count = C.c_int()
devices = Xi.XIQueryDevice(display, 0, C.byref(count))
for index in range(count.value):
    if devices[index].use in (1, 2):
        print(devices[index].name.decode())
