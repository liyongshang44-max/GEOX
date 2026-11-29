import json,hashlib,base64,pathlib,sys
from acquire_context import exact_field,parse_knmi
p=pathlib.Path(sys.argv[1])
receipt=json.loads((p/'RECEIPT.json').read_text())
assert receipt['status']=='PASS_SOURCE_SERIES_ONLY'
exact_field((p/'PDOK-ORIGINAL.geojson').read_bytes())
expected=dict(zip(('340','323','350'),["a7ff83eb20fc193634d91bb9d3ca88b53aca5b2451b3be9900e1d1bfa4dc5445","04a4806210ea907de17286d69aedbbebf0a58c1f76749fe321ee91fabcd697f1","d91795d0cb8d2407225b9741b703684b81f8ca1b8e93730c9ce100af0310906a"]))
out=[]
for c in receipt['candidates']:
    sid=c['station_id']
    raw=(p/('KNMI-'+sid+'.csv')).read_bytes()
    digest=hashlib.sha256(raw).hexdigest()
    assert digest==expected[sid]==c['raw_sha256']
    stations,rows=parse_knmi(raw)
    assert sid in stations and set(s for s,_ in rows)=={sid}
    out.append(dict(station_id=sid,start='2016-01-01',end='2025-12-31',acquired_at='2026-11-29T04:03:46.312Z',original_base64=base64.b64encode(raw).decode(),original_sha256='sha256:'+digest,mapping_ref='TEST_ONLY:PDOK-reference-station-history',reference_connection_id='TEST_ONLY:KNMI-public'))
assert len(out)==3 and {x['station_id'] for x in out}==set(expected)
pathlib.Path(sys.argv[2]).write_text(json.dumps(out))
