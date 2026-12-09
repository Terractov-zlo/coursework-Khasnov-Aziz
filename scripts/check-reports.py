"""Verify submitted documents against the measured assignment settings."""
from pathlib import Path
from io import BytesIO
import json
import re
from docx import Document
from docx.oxml.ns import qn
from pypdf import PdfReader
from PIL import Image
from pptx import Presentation

ROOT=Path(__file__).resolve().parents[1];DOCS=ROOT/'docs'
results=[]
def paragraph_value(p,name,default=None):
    value=getattr(p.paragraph_format,name)
    style=p.style
    while value is None and style is not None:
        value=getattr(style.paragraph_format,name);style=style.base_style
    return default if value is None else value

def run_font_value(run,p,name):
    value=getattr(run.font,name);style=p.style
    while value is None and style is not None:
        value=getattr(style.font,name);style=style.base_style
    return value

for path in DOCS.glob('*.docx'):
    d=Document(path);s=d.sections[0]
    def near(a,b):return abs(a-b)<.02
    assert all(near(a.cm,b) for a,b in [(s.page_width,21),(s.page_height,29.7),(s.left_margin,3),(s.right_margin,1.5),(s.top_margin,2),(s.bottom_margin,2)])
    n=d.styles['Normal'];assert n.font.name=='Times New Roman' and n.font.size.pt==12
    assert n.paragraph_format.line_spacing==1 and near(n.paragraph_format.first_line_indent.cm,1.25)
    assert s.different_first_page_header_footer
    for p in d.paragraphs:
        if p.style.name.startswith('Heading') or re.match(r'^(?:Таблица \d+ -|Продолжение таблицы \d+|Листинг \d+\.)',p.text):
            assert paragraph_value(p,'alignment')==1,('Heading must be centred',p.text)
            assert paragraph_value(p,'first_line_indent',0)==0
    text='\n'.join(p.text for p in d.paragraphs)+'\n'+'\n'.join(c.text for t in d.tables for r in t.rows for c in r.cells)
    assert not any(chr(c) in text for c in [8211,8212,8213])
    images=0
    figure_groups=[]
    for pi,p in enumerate(d.paragraphs):
        for blip,extent in zip(p._p.xpath('.//a:blip'),p._p.xpath('.//wp:extent')):
            part=d.part.related_parts[blip.get(qn('r:embed'))]
            with Image.open(BytesIO(part.blob)) as im:w,h=im.size
            actual=int(extent.get('cx'))/int(extent.get('cy'))
            assert abs(actual/(w/h)-1)<.002
            assert int(extent.get('cx'))<=s.page_width-s.left_margin-s.right_margin+100
            images+=1
            caption=d.paragraphs[pi+1];note=d.paragraphs[pi+2]
            assert caption.text.startswith(f'Рисунок {images} - ')
            assert note.text.startswith('Примечание - составлено автором ')
            assert all(x.alignment==1 and paragraph_value(x,'first_line_indent',0)==0 for x in [p,caption,note])
            assert p.paragraph_format.keep_with_next and caption.paragraph_format.keep_with_next
            assert paragraph_value(note,'keep_together',False)
            assert all(run_font_value(r,x,'size').pt==12 for x in [caption,note] for r in x.runs)
            figure_groups.append((caption.text,note.text))
    figure_layout=json.loads((ROOT/'.local/report-layout'/(path.stem+'.figures.json')).read_text(encoding='utf-8-sig'))
    assert len(figure_layout)==images
    for layout in figure_layout:
        assert len({layout[k] for k in ['imagePage','captionStartPage','captionEndPage','noteStartPage','noteEndPage']})==1,('Figure, caption and source note must share one page',layout['caption'])
    table_groups={}
    for table in d.tables:
        caption=table._tbl.tblPr.find(qn('w:tblCaption')).get(qn('w:val'))
        number=int(re.search(r'(?:Таблица|Продолжение таблицы) (\d+)',caption).group(1))
        continuation=caption.startswith('Продолжение')
        table_groups.setdefault(number,[]).append(table)
        header_count=1 if continuation else 2
        assert sum(bool(r._tr.xpath('./w:trPr/w:tblHeader')) for r in table.rows)==header_count
        assert all(paragraph_value(p,'alignment')==1 for row in table.rows[:header_count] for c in row.cells for p in c.paragraphs)
        numbered=table.rows[header_count-1]
        assert [c.text for c in numbered.cells]==[str(i+1) for i in range(len(table.columns))]
        assert all(run_font_value(r,p,'italic') for c in numbered.cells for p in c.paragraphs for r in p.runs)
        assert table.rows[0]._tr.xpath('./w:trPr/w:tblHeader')
        assert all(r._tr.xpath('./w:trPr/w:cantSplit') for r in table.rows)
        assert near(sum(c.width.cm for c in table.rows[0].cells),16.5)
        assert near(sum(c.width.cm for c in table.columns),16.5)
        borders=table._tbl.tblPr.find(qn('w:tblBorders'))
        assert borders is not None and len(borders)==6
        assert all(b.get(qn('w:color'))=='000000' and b.get(qn('w:sz'))=='4' for b in borders)
        for row in table.rows:
            for cell in row.cells:
                for p in cell.paragraphs:
                    assert paragraph_value(p,'first_line_indent',0)==0 and paragraph_value(p,'line_spacing',1)==1
                    assert paragraph_value(p,'space_before',0)==0 and paragraph_value(p,'space_after',0)==0
                    assert all(run_font_value(r,p,'name')=='Times New Roman' and run_font_value(r,p,'size').pt==11 for r in p.runs)
    for number,parts in table_groups.items():
        row_numbers=[]
        assert parts[0].rows[0].cells[0].text=='№'
        for pi,table in enumerate(parts):
            note_cells=[tc for row in table.rows for tc in row._tr.tc_lst if ''.join(tc.itertext()).startswith('Примечание -')]
            assert len(note_cells)==(1 if pi==len(parts)-1 else 0),('Source note must occur only in final fragment',number)
            if note_cells:
                assert table.rows[-1]._tr.tc_lst==note_cells
                assert note_cells[0].grid_span==len(table.columns)
            header_count=2 if pi==0 else 1
            data_rows=table.rows[header_count:-1] if note_cells else table.rows[header_count:]
            row_numbers.extend(row.cells[0].text for row in data_rows)
        assert row_numbers==[str(i+1) for i in range(len(row_numbers))],('Data rows must have continuous numbering across fragments',number,row_numbers)
    layouts=json.loads((ROOT/'.local/report-layout'/(path.stem+'.json')).read_text(encoding='utf-8-sig'))
    assert len(layouts)==len(d.tables)
    for layout in layouts:
        pages={r['startPage'] for r in layout['rows']}|{r['endPage'] for r in layout['rows']}
        assert len(pages)==1, ('Table fragment crosses a page boundary',layout['caption'],pages)
        assert layout['captionPage'] in pages, ('Caption separated from table',layout['caption'])
        assert abs(layout['leftIndentPoints']-layout['cellPaddingPoints'])<.2
        if layout['firstBodyTextX'] is not None:
            assert abs(layout['firstBodyTextX']-layout['cellPaddingPoints']-layout['pageLeftPoints'])<.5,('Table border does not meet page margin',layout['caption'])
        if layout['caption'].startswith('Продолжение'):assert len(layout['rows'])>=5
    wp=json.loads(path.with_suffix('.pages.json').read_text(encoding='utf-8-sig'))
    pdf=PdfReader(path.with_suffix('.pdf'));pdftext='\n'.join(p.extract_text() for p in pdf.pages)
    pdf_pages=[' '.join(p.extract_text().split()) for p in pdf.pages]
    for caption,note in figure_groups:
        assert any(' '.join(caption.split()) in page and ' '.join(note.split()) in page for page in pdf_pages),('PDF figure caption and note separated',caption)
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
        assert all(h['title'].startswith('ПРИЛОЖЕНИЕ ') for h in heads[-2:])
        actual_heads=[p.text for p in d.paragraphs if p.style.name=='Heading 1']
        assert actual_heads[-3]=='СПИСОК ИСПОЛЬЗОВАННЫХ ИСТОЧНИКОВ'
        assert all(t.startswith('ПРИЛОЖЕНИЕ ') for t in actual_heads[-2:])
        assert [p.text for p in d.paragraphs if p.text.strip()][-1].startswith('Примечание.')
    else:assert 3<=len(wp)<=5 and 3<=len(pdf.pages)<=5
    results.append({'file':path.name,'wordPages':len(wp),'pdfPages':len(pdf.pages),'images':images,'figures':'Reference photo: centred image, numbered caption below, source note below caption; TNR 12; entire group on one page in Word and PDF','tableFragments':len(d.tables),'rowNumbering':'Every table has a number column; data-row numbers continue across fragments without duplicates or gaps','tables':'Reference photo: normal TNR 11 headings; italic column numbers; continuation with column numbers only; merged source note only in final fragment; black 0.5 pt borders; 16.5 cm width; captions and complete rows kept together','appendices':'after sources at the end' if course else 'not required in brief practice report','format':'A4 portrait, 3/1.5/2/2 cm; TNR 12; single; first line 1.25 cm','longDashes':0,'imageAspectRatio':'preserved'})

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
