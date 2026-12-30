"""Refresh the offline preview without rewriting the source workbook."""
from pathlib import Path
import json
import xml.etree.ElementTree as E
import zipfile

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'Catàleg exercicis.xlsx'
NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
N = {'m': NS}

def read_rows(z):
    strings = []
    if 'xl/sharedStrings.xml' in z.namelist():
        strings = [''.join(x.itertext()) for x in E.fromstring(z.read('xl/sharedStrings.xml')).findall('m:si', N)]
    rows = []
    for r in E.fromstring(z.read('xl/worksheets/sheet1.xml')).findall('m:sheetData/m:row', N):
        cells = {}
        for c in r.findall('m:c', N):
            v = c.find('m:v', N)
            value = v.text if v is not None else ''
            if c.get('t') == 's': value = strings[int(value)]
            elif c.get('t') == 'inlineStr': value = ''.join(c.find('m:is', N).itertext())
            cells[''.join(x for x in c.get('r') if x.isalpha())] = value
        rows.append(cells)
    headers = {col: value.strip() for col, value in rows[0].items()}
    if len(set(headers.values())) != len(headers) or 'ID' not in headers.values():
        raise ValueError('Cal una columna ID i capçaleres úniques.')
    return [{name: row.get(col, '') for col, name in headers.items()}
            for row in rows[1:] if any(row.values())]


def main():
    with zipfile.ZipFile(SOURCE) as z:
        rows = read_rows(z)
    ids = {row['ID'].strip() for row in rows}
    if not rows or '' in ids or len(ids) != len(rows):
        raise ValueError('Cal un ID únic i no buit per exercici.')
    values = [list(rows[0])] + [list(row.values()) for row in rows]
    preview = 'window.CATALOG_PREVIEW_ROWS = ' + json.dumps(values, ensure_ascii=False) + ';\n'
    (ROOT / 'catalog-preview-data.js').write_text(preview, encoding='utf-8')
    print(f'{len(rows)} exercises, {len(values[0])} columns.')


if __name__ == '__main__':
    main()
