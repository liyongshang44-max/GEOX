import datetime as dt
import unittest
from acquire_context import parse_knmi,summary,distance_km,exact_field
class ContextTest(unittest.TestCase):
    def test_missing_trace_and_identity(self):
        raw=b"# 260  5.177 52.101 2.00 DE BILT\n# STN,YYYYMMDD,TG,TN,TX,RH\n260,20250101,10,-1,20,-1\n260,20250102,11,,21,0\n"
        stations,rows=parse_knmi(raw)
        self.assertEqual(stations["260"]["longitude"],5.177)
        s=summary(rows,"260",dt.date(2025,1,1),dt.date(2025,1,3))
        self.assertEqual(s["missing_days"],1)
        self.assertEqual(s["missing_by_variable"]["TN"],2)
        self.assertEqual(s["trace_precip_days"],1)
        self.assertEqual(s["observed_air_frost_days_TN_below_0C"],1)
        self.assertEqual(s["representativeness"],"NOT_ESTABLISHED")
        with self.assertRaises(ValueError): parse_knmi(raw+b"260,20250102,11,1,21,0\n")
        # Discovery may return measurements without a matching metadata row;
        # retain the raw measurement, but it is ineligible for spatial selection.
        meta,unknown=parse_knmi(raw+b"999,20250101,10,1,20,0\n")
        self.assertIn(("999","2025-01-01"),unknown)
        self.assertNotIn("999",meta)
        with self.assertRaises(ValueError): exact_field(b"{}")
        self.assertEqual(distance_km([5,52],[5,52]),0)
if __name__=="__main__": unittest.main()
