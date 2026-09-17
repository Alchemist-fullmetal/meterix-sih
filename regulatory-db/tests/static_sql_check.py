from pathlib import Path
import json,re
ROOT=Path(__file__).resolve().parents[1]
sql_files=sorted([*ROOT.glob('migrations/*.sql'),*ROOT.glob('seed/*.sql'),*ROOT.glob('views/*.sql'),*ROOT.glob('functions/*.sql')])
assert sql_files
for p in sql_files:
    s=p.read_text(encoding='utf-8')
    if not s.strip(): raise AssertionError(f'Empty SQL: {p}')
    # Every transactional seed/migration started with BEGIN should commit.
    if re.search(r'^\s*BEGIN\s*;',s,re.M|re.I):
        assert re.search(r'COMMIT\s*;\s*$',s,re.I), f'Missing terminal COMMIT: {p}'
    # Catch accidental unresolved merge markers/templates.
    for bad in ['<<<<<<<','=======\n>>>>>>>','{{']:
        assert bad not in s, f'Unresolved artifact {bad!r} in {p}'
    # Basic parenthesis balance after removing single-quoted strings/comments. This is
    # not a PostgreSQL parser, but catches common generated-file truncation errors.
    scrub=re.sub(r"'(?:''|[^'])*'", "''", s, flags=re.S)
    scrub=re.sub(r'--[^\n]*','',scrub)
    assert scrub.count('(')==scrub.count(')'), f'Parenthesis imbalance in {p}: {scrub.count("(")} vs {scrub.count(")")}'

for p in ROOT.glob('source_data/*.json'):
    json.loads(p.read_text(encoding='utf-8'))

build=(ROOT/'build_all.sql').read_text(encoding='utf-8')
for p in sql_files:
    rel=p.relative_to(ROOT).as_posix()
    assert f'\\i {rel}' in build, f'{rel} not loaded by build_all.sql'

print(f'Phoenix Regulatory DB static SQL/package check passed: {len(sql_files)} SQL files')
