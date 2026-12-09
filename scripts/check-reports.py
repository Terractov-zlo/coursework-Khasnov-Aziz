"""Verify submitted documents against the measured assignment settings."""
from pathlib import Path
from io import BytesIO
import json
from docx import Document
from docx.oxml.ns import qn
from pypdf import PdfReader
from PIL import Image
from pptx import Presentation

ROOT=Path(__file__).resolve().parents[1];DOCS=ROOT/'docs'
results=[]
for path in DOCS.glob('*.docx'):
    d=Document(path);s=d.sections[0]
    def near(a,b):return abs(a-b)<.02
    assert all(near(a.cm,b) for a,b in [(s.page_width,21),(s.page_height,29.7),(s.left_margin,3),(s.right_margin,1.5),(s.top_margin,2),(s.bottom_margin,2)])
    n=d.styles['Normal'];assert n.font.name=='Times New Roman' and n.font.size.pt==12
    assert n.paragraph_format.line_spacing==1 and near(n.paragraph_format.first_line_indent.cm,1.25)
    assert s.different_first_page_header_footer
    text='\n'.join(p.text for p in d.paragraphs)+'\n'+'\n'.join(c.text for t in d.tables for r in t.rows for c in r.cells)
    assert not any(chr(c) in text for c in [8211,8212,8213])
    images=0
    for p in d.paragraphs:
        for blip,extent in zip(p._p.xpath('.//a:blip'),p._p.xpath('.//wp:extent')):
            part=d.part.related_parts[blip.get(qn('r:embed'))]
            with Image.open(BytesIO(part.blob)) as im:w,h=im.size
            actual=int(extent.get('cx'))/int(extent.get('cy'))
            assert abs(actual/(w/h)-1)<.002
            assert int(extent.get('cx'))<=s.page_width-s.left_margin-s.right_margin+100
            images+=1
    for table in d.tables:
        assert table.rows[0]._tr.xpath('./w:trPr/w:tblHeader')
        assert all(r._tr.xpath('./w:trPr/w:cantSplit') for r in table.rows)
    wp=json.loads(path.with_suffix('.pages.json').read_text(encoding='utf-8-sig'))
    pdf=PdfReader(path.with_suffix('.pdf'));pdftext='\n'.join(p.extract_text() for p in pdf.pages)
    assert not any(chr(c) in pdftext for c in [8211,8212,8213])
    assert all(near(float(p.mediabox.width)/72*2.54,21) and near(float(p.mediabox.height)/72*2.54,29.7) for p in pdf.pages)
    assert sum(len(p.images) for p in pdf.pages)==images
    assert all(len(p.extract_text().strip())>70 for p in pdf.pages)
    course=len(wp)>10
    if course:
        heads=json.loads(path.with_suffix('.headings.json').read_text(encoding='utf-8'))
        # The last two level-0 headings are the appendices. Sources are part of the main text.
        app=heads[-2]['page'];assert app-1>=25
        conclusion=heads[-5]['page'];sources=heads[-3]['page'];assert sources-conclusion==2
    else:assert 3<=len(wp)<=5 and 3<=len(pdf.pages)<=5
    results.append({'file':path.name,'wordPages':len(wp),'pdfPages':len(pdf.pages),'images':images,'format':'A4 portrait, 3/1.5/2/2 cm; TNR 12; single; first line 1.25 cm','longDashes':0,'imageAspectRatio':'preserved'})

for path in DOCS.glob('*.pptx'):
    p=Presentation(path);assert len(p.slides)<=15
    for slide in p.slides:
        for shape in slide.shapes:
            assert shape.left>=0 and shape.top>=0
            assert shape.left+shape.width<=p.slide_width+50 and shape.top+shape.height<=p.slide_height+50
        assert len(slide.notes_slide.notes_text_frame.text)>100
    results.append({'file':path.name,'slides':len(p.slides),'speakerNotes':True})
(DOCS/'document-checks.json').write_text(json.dumps({'passed':True,'documents':results},ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps(results,ensure_ascii=False,indent=2))
