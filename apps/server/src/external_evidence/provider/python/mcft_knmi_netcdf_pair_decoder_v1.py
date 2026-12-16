"""KNMI UWCW ha43 retained pair decoder; TEST_ONLY, no network or defaults.
Reuses the proven FieldProbe scanline / spherical grid matching and CF checks.
The authorized host supplies the exact stored boundary and original hashes.
"""
import hashlib
import json
import math
import sys
from datetime import datetime, timezone
from pathlib import Path

import netCDF4
import numpy as np


def need(ok, code):
    if not ok:
        raise ValueError(code)


def iso(t):
    return datetime.fromtimestamp(int(t), timezone.utc).isoformat().replace("+00:00", "Z")


def decode(file, expected, variable, cycle, issued, ring, xx, yy):
    need(file.name == f"uwcw-ha-det-nl-2km_{cycle}_{variable}.nc", "SOURCE_FILENAME")
    need(0 < file.stat().st_size <= 64 * 1024 * 1024, "SOURCE_SIZE")
    need(hashlib.sha256(file.read_bytes()).hexdigest() == expected, "SOURCE_HASH")
    with netCDF4.Dataset(file, "r") as d:
        need(d.data_model == "NETCDF4" and d.institution == "KNMI" and d.source == "UWCW"
             and d.model_version == "ha43" and d.forecast_run == iso(issued)[:13], "SOURCE_METADATA")
        lat = np.asarray(d["latitude"][:], dtype=float)
        lon = np.asarray(d["longitude"][:], dtype=float)
        need(lat.shape == lon.shape == (390,) and np.isfinite(lat).all() and np.isfinite(lon).all(), "GRID_INVALID")
        need(all(np.all(np.diff(a) > 0) or np.all(np.diff(a) < 0) for a in (lat, lon)), "GRID_MONOTONE")
        need(d["latitude"].units == "degrees_north" and d["longitude"].units == "degrees_east", "GRID_UNITS")
        need(lat.min() <= ring[:,1].min() <= ring[:,1].max() <= lat.max()
             and lon.min() <= ring[:,0].min() <= ring[:,0].max() <= lon.max(), "FIELD_OUTSIDE_GRID")
        v = d[variable]
        mapping = d[v.grid_mapping]
        need(v.grid_mapping == "latitude_longitude" and mapping.grid_mapping_name == "latitude_longitude"
             and mapping.proj4_params == "+proj=longlat +a=6371229.0 +e=0 +no_defs", "GRID_MAPPING")
        i = int(np.argmin(np.abs(lat - yy)))
        j = int(np.argmin(np.abs(lon - xx)))
        a, c, dl = math.radians(yy), math.radians(float(lat[i])), math.radians(float(lon[j]) - xx)
        dist = 2 * 6371229 * math.asin(min(1, math.sqrt(math.sin((c-a)/2)**2 + math.cos(a)*math.cos(c)*math.sin(dl/2)**2)))
        need(dist <= 2500, "GRID_DISTANCE")
        tv, rt = d["time"], d["forecast_reference_time"]
        need(tv.units == rt.units == "seconds since 1970-01-01T00:00:00+00:00"
             and tv.calendar == rt.calendar == "proleptic_gregorian", "TIME_UNITS")
        t = np.asarray(tv[:], dtype=np.int64)
        need(int(rt[...]) == issued and np.array_equal(t, issued + 3600*np.arange(1,61)), "FORECAST_AXIS")
        if variable == "air-temperature-hagl":
            need(v.dimensions == ("time","hagl","latitude","longitude") and v.shape == (60,1,390,390)
                 and int(d["hagl"][0]) == 2 and v.units == "C" and v.standard_name == "air_temperature"
                 and v.time_window == "instant", "TEMPERATURE_SEMANTICS")
            raw = v[:,0,i,j]
        else:
            need(v.dimensions == ("time","gl","latitude","longitude") and v.shape == (60,1,390,390)
                 and v.units == "mm" and v.standard_name == "rainfall_amount" and v.time_window == "01h",
                 "RAIN_SEMANTICS")
            raw = v[:,0,i,j]
        need(not np.ma.getmaskarray(raw).any(), "POINT_VALUES_MISSING")
        values = np.asarray(raw, dtype=float)
        need(values.shape == (60,) and np.isfinite(values).all(), "POINT_VALUES_INVALID")
        need(variable != "rainfall-accumulation-01h-gl" or np.all(values >= 0), "RAIN_NEGATIVE")
        grid_hash = hashlib.sha256(lat.astype("<f8").tobytes()+lon.astype("<f8").tobytes()+mapping.proj4_params.encode()).hexdigest()
        grid = {"method":"INTERIOR_SCANLINE_POINT_NEAREST_GRID_CENTER_ANGULAR_MATCH",
                "index_lat":i,"index_lon":j,"field_point_lon":xx,"field_point_lat":yy,
                "grid_lat":float(lat[i]),"grid_lon":float(lon[j]),"distance_m_spherical":round(dist,3),
                "whole_field_representative":False,"datum_transform_verified":False}
        return grid_hash, grid, t, values, {"filename":file.name,"sha256":expected,"variable":variable,
            "original_units":v.units,"time_window":v.time_window,"standard_name":v.standard_name}


def main():
    boundary, issue_ms, air, air_sha, rain, rain_sha, output = sys.argv[1:]
    issued = int(issue_ms) // 1000
    need(int(issue_ms) == issued * 1000 and issued % 3600 == 0, "ISSUE_TIME")
    cycle = iso(issued)[:13].replace("-", "")
    b = json.loads(Path(boundary).read_text(encoding="utf-8"))
    geom = b["geometry"]
    need(geom["type"] == "Polygon" and len(geom["coordinates"]) == 1, "POLYGON_SINGLE_RING")
    ring = np.asarray(geom["coordinates"][0], dtype=float)
    need(ring.ndim == 2 and ring.shape[1] == 2 and 4 <= len(ring) <= 501
         and np.isfinite(ring).all() and np.array_equal(ring[0],ring[-1]), "POLYGON_INVALID")
    yy = float((ring[:,1].min()+ring[:,1].max())/2)
    cross = []
    for (x1,y1),(x2,y2) in zip(ring[:-1],ring[1:]):
        if (y1 > yy) != (y2 > yy):
            cross.append(float(x1+(yy-y1)*(x2-x1)/(y2-y1)))
    cross.sort()
    need(len(cross) >= 2 and len(cross) % 2 == 0, "POLYGON_INTERIOR")
    lo,hi = max(zip(cross[::2],cross[1::2]),key=lambda x:x[1]-x[0])
    need(hi > lo, "POLYGON_INTERIOR")
    xx = (lo+hi)/2
    a = decode(Path(air),air_sha,"air-temperature-hagl",cycle,issued,ring,xx,yy)
    r = decode(Path(rain),rain_sha,"rainfall-accumulation-01h-gl",cycle,issued,ring,xx,yy)
    need(a[0] == r[0] and a[1] == r[1] and np.array_equal(a[2],r[2]), "PAIR_GRID_TIME_MISMATCH")
    pair = {"status":"PASS_KNMI_REAL_FIELD_POINT_WEATHER_TEST_ONLY",
            "scope":{k:b[k] for k in ("tenant_id","project_id","group_id","field_id")},
            "boundary_sha256":b["boundary_sha256"],"boundary_version":b["boundary_version"],
            "source":"KNMI UWCW ha43 CC BY 4.0","forecast_reference_time":iso(issued),"grid":a[1],
            "horizon_hours":60,"whole_field_representative":False,"production_authorized":False,
            "sources":[a[4],r[4]],"points":[{"target_time":iso(t),"air_temperature_c":float(x),
            "rainfall_mm":float(y)} for t,x,y in zip(a[2],a[3],r[3])]}
    with open(output,"x",encoding="utf-8") as out:
        json.dump(pair,out,indent=2,allow_nan=False)


if __name__ == "__main__":
    try:
        main()
    except Exception:
        print("HOLD_KNMI_NETCDF_PAIR_DECODE",file=sys.stderr)
        sys.exit(1)
