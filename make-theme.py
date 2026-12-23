# file:// で開いたときに使う style.css の写しを作る
import json,pathlib
d=pathlib.Path(__file__).parent
(d/'theme-sheets.js').write_text('window.ES_SHEETS='+json.dumps({'style.css':(d/'style.css').read_text(encoding='utf-8')},ensure_ascii=False),encoding='utf-8')
