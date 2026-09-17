from __future__ import annotations
import csv
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

catalog = list(csv.DictReader((ROOT / 'source_data/base_schedule_catalog.csv').open(encoding='utf-8')))
assert len(catalog) == 42, f'Expected 42 base schedule catalogue rows, got {len(catalog)}'
assert len({r['code'] for r in catalog}) == len(catalog), 'Duplicate catalogue code'
assert any(r['code'] == 'NAWI' and r['status'] == 'STRUCTURED' for r in catalog)

rows17 = list(csv.DictReader((ROOT / 'source_data/nawi_table17_classification.csv').open(encoding='utf-8')))
assert len(rows17) == 6
assert {r['accuracy_class'] for r in rows17} == {'I','II','III','IV'}

rows20 = list(csv.DictReader((ROOT / 'source_data/nawi_table20_mpe.csv').open(encoding='utf-8')))
assert len(rows20) == 12
for cls in ['I','II','III','IV']:
    bands = sorted((r for r in rows20 if r['accuracy_class'] == cls), key=lambda r: int(r['band_index']))
    assert [int(r['band_index']) for r in bands] == [1,2,3]

# Reference Class III / e=10 g boundaries used by Phoenix.
def mpe(class_name: str, load_e: float):
    candidates = [r for r in rows20 if r['accuracy_class'] == class_name]
    for r in sorted(candidates, key=lambda x: int(x['band_index'])):
        lo = float(r['min_load_e_exclusive']) if r['min_load_e_exclusive'] else None
        hi = float(r['max_load_e_inclusive']) if r['max_load_e_inclusive'] else None
        if (lo is None or load_e > lo) and (hi is None or load_e <= hi):
            return float(r['mpe_multiple_e'])
    raise AssertionError(f'No MPE band for {class_name} @ {load_e}e')

assert mpe('III', 500) == 0.5
assert mpe('III', 501) == 1.0
assert mpe('III', 2000) == 1.0
assert mpe('III', 2001) == 1.5

print('Phoenix Regulatory DB source validation passed')
print(f'Base schedule catalogue rows: {len(catalog)}')
print(f'NAWI Table 17 rows: {len(rows17)}')
print(f'NAWI Table 20 rows: {len(rows20)}')
