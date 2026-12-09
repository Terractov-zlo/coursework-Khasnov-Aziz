"""Render all report blocks, including tables and inline images, to a paginated PDF."""
from io import BytesIO
import sys
from pathlib import Path
import json, re
from xml.sax.saxutils import escape
from docx import Document
from docx.text.paragraph import Paragraph as WordParagraph
from docx.table import Table as WordTable
from docx.oxml.ns import qn
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    BaseDocTemplate, PageTemplate, Frame, Paragraph, Spacer, PageBreak,
    Image, LongTable, TableStyle, KeepTogether,
)
from reportlab.platypus.tableofcontents import TableOfContents
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.enums import TA_LEFT, TA_CENTER, TA_RIGHT, TA_JUSTIFY
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / 'docs'
target = DOCS / ((sys.argv[1] if len(sys.argv)>1 else 'Курсовая_Интернет_магазин_Хасанов_Азиз') + '.pdf')
document = Document(target.with_suffix('.docx'))
for name, file in [('TNR', 'times.ttf'), ('TNR-Bold', 'timesbd.ttf'), ('TNR-Italic', 'timesi.ttf'), ('Mono', 'consola.ttf')]:
    pdfmetrics.registerFont(TTFont(name, str(Path('C:/Windows/Fonts') / file)))
pdfmetrics.registerFontFamily('TNR', normal='TNR', bold='TNR-Bold', italic='TNR-Italic', boldItalic='TNR-Bold')
section = document.sections[0]
page_size = (section.page_width.pt, section.page_height.pt)
left = section.left_margin.pt; right = section.right_margin.pt
top = section.top_margin.pt; bottom = section.bottom_margin.pt
width = page_size[0] - left - right
height = page_size[1] - top - bottom
body = ParagraphStyle('body', fontName='TNR', fontSize=12, leading=14.3, alignment=TA_JUSTIFY, firstLineIndent=35.43, spaceAfter=0, allowWidows=0, allowOrphans=0)
head1 = ParagraphStyle('head1', parent=body, fontName='TNR-Bold', alignment=TA_CENTER, firstLineIndent=0, spaceBefore=12, spaceAfter=10, keepWithNext=True)
head2 = ParagraphStyle('head2', parent=head1)
caption = ParagraphStyle('caption', parent=body, fontSize=12, leading=14.3, firstLineIndent=0, alignment=TA_CENTER, spaceAfter=6)
tablecell = ParagraphStyle('cell', parent=body, fontSize=11, leading=13.1, firstLineIndent=0, alignment=TA_LEFT, spaceAfter=0, splitLongWords=True)
code = ParagraphStyle('code', parent=body, fontName='Mono', fontSize=10, leading=12, firstLineIndent=0, alignment=TA_LEFT, spaceAfter=0)

class Report(BaseDocTemplate):
    def __init__(self, path):
        super().__init__(str(path), pagesize=page_size, leftMargin=left, rightMargin=right, topMargin=top, bottomMargin=bottom,
                         title=document.core_properties.title, author='Хасанов Азиз Анварджонович')
        frame = Frame(left, bottom, width, height, leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0)
        self.addPageTemplates(PageTemplate(id='report', frames=frame, onPage=self.footer))
        self.records = []

    def beforeDocument(self):
        self.records = []

    def footer(self, canvas, doc):
        if doc.page > 1:
            canvas.saveState(); canvas.setFont('TNR', 12)
            canvas.drawCentredString(page_size[0] / 2, section.footer_distance.pt + 2, str(doc.page)); canvas.restoreState()

    def afterFlowable(self, flow):
        if hasattr(flow, 'report_heading'):
            level, title = flow.report_heading
            key = f'heading-{len(self.records)}'
            self.canv.bookmarkPage(key)
            self.notify('TOCEntry', (level, title, self.page, key))
            self.records.append({'level': level, 'title': title, 'page': self.page})

blocks = []
for element in document.element.body.iterchildren():
    if element.tag == qn('w:p'): blocks.append(WordParagraph(element, document))
    elif element.tag == qn('w:tbl'): blocks.append(WordTable(element, document))

def safe(value):
    return escape(value).replace('\n', '<br/>').replace('\t', '&#160;&#160;&#160;&#160;')

def paragraph_flow(paragraph, cover=False):
    text = paragraph.text
    if not text.strip(): return None
    if paragraph.style.name.startswith('Heading'):
        level = 0 if paragraph.style.name == 'Heading 1' else 1
        flow = Paragraph(safe(text), head1 if level == 0 else head2)
        flow.report_heading = (level, text)
        return flow
    mono = any(run.font.name == 'Consolas' for run in paragraph.runs)
    style = code if mono else caption if text.startswith('Рисунок ') else ParagraphStyle('p', parent=body)
    if not mono:
        style = ParagraphStyle('local', parent=style)
        style.alignment = {0: TA_LEFT, 1: TA_CENTER, 2: TA_RIGHT, 3: TA_JUSTIFY}.get(paragraph.alignment, style.alignment)
        if paragraph.paragraph_format.first_line_indent is not None:
            style.firstLineIndent = paragraph.paragraph_format.first_line_indent.pt
        if paragraph.paragraph_format.left_indent is not None:
            style.leftIndent = paragraph.paragraph_format.left_indent.pt
        if paragraph.paragraph_format.right_indent is not None:
            style.rightIndent = paragraph.paragraph_format.right_indent.pt
        if paragraph.paragraph_format.space_before is not None:
            style.spaceBefore = paragraph.paragraph_format.space_before.pt
        if paragraph.paragraph_format.space_after is not None:
            style.spaceAfter = paragraph.paragraph_format.space_after.pt
        if paragraph.runs and paragraph.runs[0].font.size:
            style.fontSize = paragraph.runs[0].font.size.pt
            style.leading = style.fontSize * 1.19
        if paragraph.paragraph_format.keep_with_next and not text.startswith('Таблица '):
            style.keepWithNext = True
        if cover:
            style.spaceBefore = paragraph.paragraph_format.space_before.pt if paragraph.paragraph_format.space_before else 0
            style.spaceAfter = paragraph.paragraph_format.space_after.pt if paragraph.paragraph_format.space_after else 4
    if mono:
        content = safe(text).replace(' ', '&#160;')
    else:
        content = ''
        for run in paragraph.runs:
            fragment = safe(run.text)
            if run.bold: fragment = '<b>' + fragment + '</b>'
            content += fragment
        if not content: content = safe(text)
    flow=Paragraph(content, style)
    if text.startswith(('Таблица ','Продолжение таблицы ')):flow.table_caption=True
    return flow

story = []; skip_toc = False; cover = True; figure_count = 0; consumed = set()
for index, block in enumerate(blocks):
    if index in consumed: continue
    if isinstance(block, WordTable):
        cell_style = tablecell
        rows = [];spans=[]
        for ri, row in enumerate(block.rows):
            cells = ['']*len(block.columns);ci=0
            while ci<len(block.columns):
                cell=row.cells[ci];span=cell._tc.grid_span
                paragraphs=[]
                for p in cell.paragraphs:
                    content=''
                    for run in p.runs:
                        fragment=safe(run.text)
                        if run.bold:fragment='<b>'+fragment+'</b>'
                        if run.italic:fragment='<i>'+fragment+'</i>'
                        content+=fragment
                    paragraphs.append(content or safe(p.text))
                text='<br/>'.join(paragraphs)
                align=TA_CENTER if cell.paragraphs[0].alignment==1 else TA_LEFT
                local=ParagraphStyle('tablelocal',parent=cell_style,alignment=align)
                cells[ci]=Paragraph(text,local)
                if span>1:spans.append(('SPAN',(ci,ri),(ci+span-1,ri)))
                ci+=span
            rows.append(cells)
        widths = [cell.width.pt for cell in block.rows[0].cells]
        factor = width / sum(widths)
        header_count=sum(bool(r._tr.xpath('./w:trPr/w:tblHeader')) for r in block.rows)
        table = LongTable(rows, colWidths=[w * factor for w in widths], repeatRows=header_count, hAlign='LEFT')
        table.setStyle(TableStyle([
            ('GRID', (0, 0), (-1, -1), .5, colors.black),
            ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
            ('BACKGROUND', (0, 0), (-1, -1), colors.white),
            ('LEFTPADDING', (0, 0), (-1, -1), 5), ('RIGHTPADDING', (0, 0), (-1, -1), 5),
            ('TOPPADDING', (0, 0), (-1, -1), 2), ('BOTTOMPADDING', (0, 0), (-1, -1), 2),
        ]+spans))
        group=[]
        if story and getattr(story[-1],'table_caption',False):group.append(story.pop())
        group.extend([table,Spacer(1,6)])
        story.append(KeepTogether(group))
        continue
    text = block.text.strip()
    if text == 'СОДЕРЖАНИЕ':
        cover = False; skip_toc = True
        story.extend([PageBreak(), Paragraph('СОДЕРЖАНИЕ', head1)])
        toc = TableOfContents()
        toc.levelStyles = [
            ParagraphStyle('toc0', fontName='TNR', fontSize=12, leading=14.3, leftIndent=0, firstLineIndent=0, spaceBefore=2),
            ParagraphStyle('toc1', fontName='TNR', fontSize=12, leading=14.3, leftIndent=10, firstLineIndent=0, spaceBefore=0),
        ]
        toc.dotsMinLevel = 0
        story.append(toc)
        continue
    if skip_toc:
        if text == 'ВВЕДЕНИЕ' and block.style.name == 'Heading 1': skip_toc = False
        else: continue
    if block.paragraph_format.page_break_before: story.append(PageBreak())
    if block.style.name.startswith('Heading'): cover = False
    if text.startswith('Листинг '):
        listing = [paragraph_flow(block)]
        following_index = index + 1
        while following_index < len(blocks):
            following = blocks[following_index]
            if not isinstance(following, WordParagraph) or not any(r.font.name == 'Consolas' for r in following.runs): break
            flow = paragraph_flow(following)
            listing.append(flow if flow else Spacer(1, 12))
            consumed.add(following_index)
            following_index += 1
        listing[0].style = ParagraphStyle('listingcaption', parent=listing[0].style, keepWithNext=False)
        story.append(KeepTogether(listing))
        continue
    blips = block._p.xpath('.//a:blip')
    if blips:
        extents = block._p.xpath('.//wp:extent')
        for blip, extent in zip(blips, extents):
            part = document.part.related_parts[blip.get(qn('r:embed'))]
            image = Image(BytesIO(part.blob), width=int(extent.get('cx')) / 12700, height=int(extent.get('cy')) / 12700)
            image.hAlign = 'CENTER'
            if index + 1 < len(blocks) and isinstance(blocks[index + 1], WordParagraph) and blocks[index + 1].text.startswith('Рисунок '):
                following = paragraph_flow(blocks[index + 1])
                figure_flows = [image, following]
                consumed.add(index + 1)
                previous = blocks[index + 1]
                following_index = index + 2
                while previous.paragraph_format.keep_with_next and following_index < len(blocks):
                    description = blocks[following_index]
                    if not isinstance(description, WordParagraph) or description.style.name.startswith('Heading'): break
                    flow = paragraph_flow(description)
                    if flow: figure_flows.append(flow)
                    consumed.add(following_index)
                    previous = description
                    following_index += 1
                story.append(KeepTogether(figure_flows))
            else: story.append(image)
            figure_count += 1
        continue
    if text.startswith('Рисунок ') and index > 0 and isinstance(blocks[index - 1], WordParagraph) and blocks[index - 1]._p.xpath('.//a:blip'):
        continue
    flow = paragraph_flow(block, cover)
    if flow: story.append(flow)
    elif cover: story.append(Spacer(1, 3))

report = Report(target)
report.multiBuild(story)
(DOCS / (target.stem+'.headings.json')).write_text(json.dumps(report.records, ensure_ascii=False, indent=2), encoding='utf-8')
print(f'PDF rendered with {figure_count} embedded figures: {target.name}')
