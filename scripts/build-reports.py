from pathlib import Path
import json,runpy,re
from datetime import datetime,timezone
from docx import Document
from docx.shared import Cm,Pt,RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH as Align
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_CELL_VERTICAL_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from PIL import Image,ImageDraw,ImageFont
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Paragraph as MeasuredParagraph
from reportlab.lib.styles import ParagraphStyle
from xml.sax.saxutils import escape

ROOT=Path(__file__).resolve().parents[1]; DOCS=ROOT/'docs'
CONTENT=runpy.run_path(str(ROOT/'scripts/shop-report-content.py'))
ENDPOINTS=json.loads((DOCS/'endpoints.json').read_text(encoding='utf-8'))
TESTS=json.loads((DOCS/'test-summary.json').read_text(encoding='utf-8'))
BROWSER=json.loads((DOCS/'browser-results.json').read_text(encoding='utf-8'))
LABELS=json.loads((DOCS/'test-labels-ru.json').read_text(encoding='utf-8'))
assert TESTS.get('success') and BROWSER.get('passed'), 'Successful test evidence required'
pdfmetrics.registerFont(TTFont('TableMeasure','C:/Windows/Fonts/times.ttf'))
pdfmetrics.registerFont(TTFont('TableMeasureBold','C:/Windows/Fonts/timesbd.ttf'))
TABLE_TEXT=ParagraphStyle('measure',fontName='TableMeasure',fontSize=11,leading=13.1)
TABLE_HEADER=ParagraphStyle('measurehead',fontName='TableMeasureBold',fontSize=11,leading=13.1)
def clean(text):return str(text).replace('\u2014','-').replace('\u2013','-').replace('\u2015','-')

# Diagram is derived from the same seven tables as schema.prisma.
image=Image.new('RGB',(1160,1100),'white');draw=ImageDraw.Draw(image)
font=ImageFont.truetype('C:/Windows/Fonts/arial.ttf',23);bold=ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf',29)
boxes=[('User',20,30,['id PK','email UK','name','passwordHash','role']),('Session',420,30,['id PK','userId FK','expiresAt']),('Order',820,30,['id PK','userId FK','clientKey','fingerprint','status','totalCents']),('Category',20,390,['id PK','name UK','slug UK']),('Product',420,390,['id PK','categoryId FK','imageId FK (optional)','name','priceCents','stock','active']),('OrderItem',820,430,['id PK','orderId FK','productId FK','name','priceCents','quantity']),('ImageAsset',420,790,['id PK','filename UK','mime','bytes','width, height'])]
for points in [[(330,110),(420,110)],[(175,30),(175,10),(975,10),(975,30)],[(330,490),(420,490)],[(730,550),(820,550)],[(975,325),(975,430)],[(575,790),(575,715)]]:draw.line(points,fill='#526d9d',width=4)
for name,x,y,fields in boxes:
 h=65+len(fields)*34;draw.rounded_rectangle((x,y,x+310,y+h),radius=10,fill='#f1f4f8',outline='#445267',width=2)
 draw.text((x+18,y+14),name,font=bold,fill='#172334')
 for i,value in enumerate(fields):draw.text((x+18,y+63+i*34),value,font=font,fill='#172334')
for x,y,label in [(340,75,'1'),(385,75,'N'),(340,450,'1'),(385,450,'N'),(740,510,'1'),(785,510,'N'),(990,345,'1'),(990,400,'N'),(590,715,'0..N'),(590,755,'0..1')]:
 draw.text((x,y),label,font=font,fill='#254f98')
draw.rectangle((355,0,655,29),fill='white');draw.text((360,0),'User 1 : N Order',font=font,fill='#254f98')
draw.text((20,1060),'1 : N - один ко многим; 0..1 - необязательная связь',font=font,fill='#445267')
image.save(DOCS/'er.png')

class Report:
 def __init__(self,title):
  self.d=Document();self.figures=0;self.tables=0;self.listings=0
  s=self.d.sections[0];s.page_width=Cm(21);s.page_height=Cm(29.7);s.left_margin=Cm(3);s.right_margin=Cm(1.5);s.top_margin=s.bottom_margin=Cm(2);s.header_distance=s.footer_distance=Cm(1);s.different_first_page_header_footer=True
  normal=self.d.styles['Normal'];normal.font.name='Times New Roman';normal.font.size=Pt(12);f=normal.paragraph_format;f.line_spacing=1;f.first_line_indent=Cm(1.25);f.space_before=f.space_after=Pt(0);f.widow_control=True
  lang=OxmlElement('w:lang');lang.set(qn('w:val'),'ru-RU');normal.element.get_or_add_rPr().append(lang)
  for name in ['Heading 1','Heading 2']:
   st=self.d.styles[name];st.font.name='Times New Roman';st.font.size=Pt(12);st.font.bold=True;st.font.color.rgb=RGBColor(0,0,0);fmt=st.paragraph_format;fmt.alignment=Align.CENTER;fmt.first_line_indent=Cm(0);fmt.space_before=Pt(12);fmt.space_after=Pt(10);fmt.line_spacing=1;fmt.keep_with_next=True
  for name in ['TOC 1','TOC 2']:
   if name not in self.d.styles:self.d.styles.add_style(name,1)
   st=self.d.styles[name];st.font.name='Times New Roman';st.font.size=Pt(12);st.paragraph_format.line_spacing=1;st.paragraph_format.space_after=Pt(0);st.paragraph_format.first_line_indent=Cm(0)
  footer=s.footer.paragraphs[0];footer.alignment=Align.CENTER;footer.paragraph_format.first_line_indent=Cm(0);field=OxmlElement('w:fldSimple');field.set(qn('w:instr'),'PAGE');footer._p.append(field)
  self.d.core_properties.author='Хасанов Азиз Анварджонович';self.d.core_properties.title=title
  self.d.core_properties.comments='';self.d.core_properties.last_modified_by='Хасанов Азиз Анварджонович';self.d.core_properties.created=datetime.now(timezone.utc);self.d.core_properties.modified=datetime.now(timezone.utc)
 def p(self,text,center=False,size=12,keep=False):
  p=self.d.add_paragraph();p.alignment=Align.CENTER if center else Align.JUSTIFY;p.paragraph_format.keep_with_next=keep
  if center:p.paragraph_format.first_line_indent=Cm(0)
  run=p.add_run(clean(text));run.font.name='Times New Roman';run.font.size=Pt(size);return p
 def body(self,text):
  for paragraph in text.strip().split('\n\n'):
   if paragraph.strip():self.p(paragraph.strip())
 def note(self,text):
  p=self.p('Примечание. '+text);p.paragraph_format.first_line_indent=Cm(0);p.paragraph_format.space_before=Pt(6);p.paragraph_format.keep_together=True
 def head(self,title,level=1,page=False):
  p=self.d.add_heading(clean(title),level);p.alignment=Align.CENTER;p.paragraph_format.first_line_indent=Cm(0);p.paragraph_format.left_indent=p.paragraph_format.right_indent=Cm(0);p.paragraph_format.page_break_before=page
 def cover(self,practice=False):
  p=self.p('ТОО «Колледж Хекслет»',True);p.runs[0].bold=True
  p=self.p('ОТЧЁТ ПО УЧЕБНОЙ ПРАКТИКЕ' if practice else 'КУРСОВАЯ РАБОТА',True);p.runs[0].bold=True;p.paragraph_format.space_before=Pt(95);p.paragraph_format.space_after=Pt(18)
  self.p('Разработка REST API интернет-магазина с клиентским приложением',True)
  self.p('ПМ4 «Разработка браузерных приложений»',True)
  self.p('Специальность: 06130100 Программное обеспечение (по видам)',True)
  self.p('Квалификация: 4S06130105 Техник информационных систем',True)
  p=self.p('Выполнил: студент 3 курса\nгруппа 12 ТИС\nХасанов Азиз Анварджонович');p.alignment=Align.RIGHT;p.paragraph_format.first_line_indent=Cm(0);p.paragraph_format.space_before=Pt(65)
  p=self.p('Преподаватель: ______________________________\nДата: «___» __________ 2026 г.\nОценка: ____ (буква), ____ (цифр. экв.), ____ (балл)');p.paragraph_format.first_line_indent=Cm(0);p.paragraph_format.space_before=Pt(60)
  p=self.p('Алматы 2026',True);p.runs[0].bold=True;p.paragraph_format.space_before=Pt(234)
 def toc(self):
  p=self.p('СОДЕРЖАНИЕ',True);p.runs[0].bold=True;p.paragraph_format.page_break_before=True
  p=self.d.add_paragraph();p.paragraph_format.first_line_indent=Cm(0);f=OxmlElement('w:fldSimple');f.set(qn('w:instr'),'TOC \\o "1-2" \\h \\z \\u');p._p.append(f)
 def table(self,title,headers,rows,widths=None,note=None):
  self.tables+=1
  headers=list(headers);rows=[list(row) for row in rows]
  weights=widths or [1]*len(headers)
  if headers[0] in ['№','Шаг']:
   headers[0]='№'
   widths=[x*16.5/sum(weights) for x in weights]
  else:
   headers=['№']+headers;rows=[[i+1]+row for i,row in enumerate(rows)]
   widths=[1]+[x*15.5/sum(weights) for x in weights]
  # Keep short column labels and individual words intact after allocating
  # the row-number column, without changing the required table font size.
  minimum=[1]
  for ci in range(1,len(headers)):
   tokens=[word for row in [headers]+rows for word in re.split(r'[\s/;,\-]+',str(row[ci])) if word]
   minimum.append((max(pdfmetrics.stringWidth(word,'TableMeasure',11) for word in tokens)+11)*2.54/72)
  for ci in range(1,len(widths)):
   deficit=max(0,minimum[ci]-widths[ci])
   while deficit>0.00001:
    donor=max((j for j in range(1,len(widths)) if j!=ci),key=lambda j:widths[j]-minimum[j])
    available=widths[donor]-minimum[donor]
    assert available>0, 'Table columns require more space'
    moved=min(deficit,available);widths[ci]+=moved;widths[donor]-=moved;deficit-=moved
  if note is None:
   if 'Jest' in title:note='Составлено автором по результатам модульных проверок: docs/jest-unit.json.'
   elif 'Supertest' in title:note='Составлено автором по результатам интеграционных проверок: docs/jest-integration.json.'
   elif 'браузера' in title:note='Составлено автором по результатам браузерной проверки: docs/browser-results.json.'
   elif title in ['Сущности и сохранённые поля','Ключи и их предметный смысл']:note='Составлено автором по модели prisma/schema.prisma и SQL-миграции проекта.'
   elif 'маршрутов' in title:note='Составлено автором по маршрутам API проекта и документации docs/endpoints.json.'
   elif 'публикации' in title or 'установки' in title:note='Составлено автором по подготовленным конфигурациям Render и Ubuntu. Фактические установки пока не выполнены.'
   else:note='Составлено автором на основании технического задания ПМ4 и материалов проекта «СВОЁ».'
  note='Примечание - '+note
  def row_height(values,header=False):
   return max(MeasuredParagraph(escape(clean(value)).replace('\n','<br/>'),TABLE_TEXT).wrap(Cm(w).pt-10,10000)[1] for value,w in zip(values,widths))+4
  numbers=[str(i+1) for i in range(len(headers))]
  number_height=row_height(numbers);note_height=MeasuredParagraph(escape(clean(note)),TABLE_TEXT).wrap(Cm(16.5).pt-10,10000)[1]+4
  # Reserve the final merged source note while splitting. The first fragment
  # has headings and column numbers; continuations repeat only the numbers.
  head_height=row_height(headers)+number_height;chunks=[];chunk=[];used=head_height
  for row in rows:
   required=row_height(row)
   if chunk and used+required+note_height>600:chunks.append(chunk);chunk=[];used=number_height
   chunk.append(row);used+=required
  if chunk:chunks.append(chunk)
  if len(chunks)>1 and len(chunks[-1])<4:
   combined=chunks[-2]+chunks[-1];mid=len(combined)//2;chunks[-2:]=[combined[:mid],combined[mid:]]
  for part,values in enumerate(chunks):
   caption=f'Таблица {self.tables} - {title}' if part==0 else f'Продолжение таблицы {self.tables}'
   p=self.p(caption,keep=True);f=p.paragraph_format;p.alignment=Align.CENTER;f.first_line_indent=Cm(0);f.space_before=Pt(6);f.space_after=Pt(4);f.keep_together=True;f.page_break_before=part>0
   t=self.d.add_table(rows=1,cols=len(headers));t.style='Table Grid';t.autofit=False;t.alignment=WD_TABLE_ALIGNMENT.LEFT
   props=t._tbl.tblPr
   for tag in ['tblW','tblInd','tblBorders','tblCellMar','tblCellSpacing']:
    for old in list(props.findall(qn('w:'+tag))):props.remove(old)
   total=OxmlElement('w:tblW');total.set(qn('w:type'),'dxa');total.set(qn('w:w'),str(Cm(16.5).twips));props.append(total)
   # Word aligns a table by the first cell's text. Compensate its 5 pt padding
   # so that the outside border, rather than the text, meets the page margin.
   indent=OxmlElement('w:tblInd');indent.set(qn('w:type'),'dxa');indent.set(qn('w:w'),'100');props.append(indent)
   borders=OxmlElement('w:tblBorders')
   for edge in ['top','left','bottom','right','insideH','insideV']:
    border=OxmlElement('w:'+edge);border.set(qn('w:val'),'single');border.set(qn('w:sz'),'4');border.set(qn('w:color'),'000000');borders.append(border)
   props.append(borders)
   margins=OxmlElement('w:tblCellMar')
   for edge,size in [('top',40),('bottom',40),('left',100),('right',100)]:
    margin=OxmlElement('w:'+edge);margin.set(qn('w:w'),str(size));margin.set(qn('w:type'),'dxa');margins.append(margin)
   props.append(margins)
   description=OxmlElement('w:tblCaption');description.set(qn('w:val'),caption);props.append(description)
   for column,w in zip(t.columns,widths):column.width=Cm(w)
   header_count=2 if part==0 else 1
   heading_rows=[headers,numbers] if part==0 else [numbers]
   for hi,heading in enumerate(heading_rows):
    target=t.rows[0] if hi==0 else t.add_row()
    for c,w,value in zip(target.cells,widths,heading):c.width=Cm(w);c.text=clean(value)
    repeat=OxmlElement('w:tblHeader');target._tr.get_or_add_trPr().append(repeat)
   for row in values:
    for c,w,value in zip(t.add_row().cells,widths,row):c.width=Cm(w);c.text=clean(value)
   note_index=None
   if part==len(chunks)-1:
    last=t.add_row();merged=last.cells[0].merge(last.cells[-1]);merged.text=clean(note);note_index=len(t.rows)-1
   for i,row in enumerate(t.rows):
    ns=OxmlElement('w:cantSplit');row._tr.get_or_add_trPr().append(ns)
    seen=set()
    for ci,c in enumerate(row.cells):
     if c._tc in seen:continue
     seen.add(c._tc)
     c.vertical_alignment=WD_CELL_VERTICAL_ALIGNMENT.CENTER
     fill=OxmlElement('w:shd');fill.set(qn('w:val'),'clear');fill.set(qn('w:fill'),'FFFFFF');c._tc.get_or_add_tcPr().append(fill)
     centered=i<header_count or headers[ci] in ['№','Шаг','Метод','Результат','guest','user','admin']
     if i==note_index:centered=False
     for p in c.paragraphs:
      p.alignment=Align.CENTER if centered else Align.LEFT;f=p.paragraph_format;f.first_line_indent=Cm(0);f.left_indent=f.right_indent=Cm(0);f.line_spacing=1;f.space_before=f.space_after=Pt(0);f.keep_together=True;f.keep_with_next=i<len(t.rows)-1
      for run in p.runs:
       run.font.name='Times New Roman';run.font.size=Pt(11);run.font.color.rgb=RGBColor(0,0,0);run.bold=False;run.italic=i==header_count-1
       fonts=run._element.get_or_add_rPr().rFonts
       for font_group in ['ascii','hAnsi','eastAsia','cs']:fonts.set(qn('w:'+font_group),'Times New Roman')
   after=self.d.add_paragraph();after.paragraph_format.first_line_indent=Cm(0);after.paragraph_format.line_spacing=Pt(6);after.paragraph_format.space_before=after.paragraph_format.space_after=Pt(0)
 def code(self,title,text):
  import textwrap
  self.listings+=1;p=self.p(f'Листинг {self.listings}. {title}',keep=True);p.alignment=Align.CENTER;p.paragraph_format.first_line_indent=Cm(0)
  lines=[]
  for line in clean(text).splitlines():lines.extend(textwrap.wrap(line,width=76,subsequent_indent='    ',replace_whitespace=False,drop_whitespace=False) or [''])
  for i,line in enumerate(lines):
   p=self.d.add_paragraph();p.paragraph_format.first_line_indent=Cm(0);p.paragraph_format.line_spacing=1;p.paragraph_format.space_after=Pt(0);p.paragraph_format.keep_with_next=i<len(lines)-1;r=p.add_run(line);r.font.name='Consolas';r.font.size=Pt(10)
 def fig(self,path,title,description='',height=13):
  self.figures+=1;relative=Path(path);path=DOCS/path
  if relative.name=='er.png':source_note='составлено автором на основании модели данных проекта (prisma/schema.prisma).'
  elif relative.name=='deployment.png':source_note='составлено автором по подготовленным файлам развёртывания проекта.'
  else:source_note='составлено автором по материалам браузерной проверки приложения «СВОЁ».'
  with Image.open(path) as im:w,h=im.size
  scale=min(Cm(16.5)/w,Cm(height)/h)
  p=self.d.add_paragraph();p.alignment=Align.CENTER;p.paragraph_format.first_line_indent=Cm(0);p.paragraph_format.keep_with_next=True;p.paragraph_format.space_before=Pt(6);p.paragraph_format.space_after=Pt(6);p.add_run().add_picture(str(path),width=int(w*scale),height=int(h*scale))
  p=self.p(f'Рисунок {self.figures} - {title}',True,keep=True);p.paragraph_format.keep_together=True;p.paragraph_format.space_after=Pt(0)
  p=self.p('Примечание - '+source_note+(' '+description if description else ''),True);p.paragraph_format.keep_together=True;p.paragraph_format.space_after=Pt(6)
 def save(self,stem):
  self.d.save(DOCS/(stem+'.docx'));return {'file':stem,'words':sum(len(p.text.split()) for p in self.d.paragraphs),'figures':self.figures,'tables':self.tables,'listings':self.listings}

def source(path,start=None,end=None):
 lines=(ROOT/path).read_text(encoding='utf-8').splitlines();return '\n'.join(lines[(start-1 if start else 0):end])

r=Report('Разработка REST API интернет-магазина с клиентским приложением')
r.cover();r.toc();r.head('ВВЕДЕНИЕ',page=True);r.body(CONTENT['INTRO'])
matrix=[['Каталог и изображения','Да','Да','Да'],['Создать заказ','Нет','Да','Да'],['История заказов','Нет','Своя','Все'],['Управление товарами','Нет','Нет','Да'],['Загрузка изображения','Нет','Нет','Да']]
dictionary=[
 ['User','id; email UNIQUE; name; passwordHash; role; createdAt','Аккаунт; хеш не возвращается'],['Session','id; userId FK; expiresAt','Отзываемый сеанс'],['Category','id; name UNIQUE; slug UNIQUE','Классификация каталога'],['Product','id; categoryId FK; imageId FK?; name; description; priceCents; stock; active; illustration; createdAt; updatedAt','Текущее состояние товара'],['ImageAsset','id; filename UNIQUE; mime; bytes; width; height; createdAt','Безопасное изображение в PostgreSQL'],['Order','id; userId FK; clientKey; fingerprint; status; totalCents; recipient; phone; address; createdAt','Заказ и получатель'],['OrderItem','id; orderId FK; productId FK; name; quantity; priceCents','Снимок строки заказа']]
for title,text in CONTENT['THEORY']:
 if title.startswith('1.1.'):r.head('ГЛАВА 1. ТЕОРЕТИЧЕСКАЯ ЧАСТЬ: ПРОЕКТИРОВАНИЕ МАГАЗИНА',page=True)
 r.head(title,2);r.body(text);key=title.split('.')[1]
 if key=='1':r.table('Сценарии участников',['Участник','Действие','Ограничение'],[['Гость','Каталог, поиск, регистрация','Без заказов и изменения ассортимента'],['Покупатель','Корзина, оформление, история','Только свои заказы'],['Администратор','Каталог и изображения','Обязательны JWT и актуальная роль']],[3.3,5.8,7.4])
 if key=='2':r.table('Приёмка функций',['Функция','Наблюдаемый результат'],[['Поиск','Изменение выдачи по q'],['Фильтры','Категория и диапазон цены объединены'],['CRUD','Создание, чтение, изменение, скрытие'],['Заказ','Строки и сумма в PostgreSQL'],['Повтор заказа','Тот же id, без повторного списания'],['Остаток','Одна успешная покупка последнего экземпляра'],['Права','401, 403 и отсутствие чужой истории'],['Файл','WebP в БД; отказ для подмены MIME'],['Выход','Старый JWT больше не работает']],[4,12.5])
 if key=='3':r.table('Нефункциональные требования',['Свойство','Решение','Подтверждение'],[['Воспроизводимость','npm ci, миграция, seed','Инструкция и отдельная тестовая БД'],['Конфиденциальность','Проекции и секреты окружения','Тесты отсутствия passwordHash'],['Согласованность','Транзакция заказа','Конкуренция и откат'],['Доступность клиента','Адаптивная сетка','Проверка ширины 390 px'],['Контролируемый ввод','Zod, ограничения файла','Отказы 400 и 413']],[4.1,5.4,7])
 if key=='4':
  r.table('Сущности и сохранённые поля',['Таблица','Поля','Назначение'],dictionary,[2.8,8.2,5.5])
  r.table('Ключи и их предметный смысл',['Ограничение','Причина'],[['User.email UNIQUE','Повторный вход относится к одному аккаунту'],['Category.slug UNIQUE','Однозначный фильтр категории'],['Order(userId, clientKey) UNIQUE','Идемпотентность в пределах пользователя'],['OrderItem(orderId, productId) UNIQUE','Одна объединённая строка на товар'],['Product.categoryId FK','Существующая категория'],['OrderItem.productId FK','Сохранённая ссылка на товар']],[7.5,9])
 if key=='5':r.fig('er.png','Схема семи таблиц магазина','PK обозначает первичный ключ, FK обозначает внешний ключ, UK обозначает уникальность. Пять предметных сущностей дополнены Session и ImageAsset.',height=18)
 if key=='6':
  r.table('Контракты реализованных маршрутов',['Метод','Адрес','Доступ и назначение'],[[e['method'],e['url'],e['access']+'. '+e['purpose']] for e in ENDPOINTS],[2,6.1,8.4])
  for method,url in [('POST','/api/auth/login'),('GET','/api/products'),('POST','/api/admin/products'),('PATCH','/api/admin/products/:id'),('POST','/api/orders'),('GET','/api/orders/:id')]:
   e=next(x for x in ENDPOINTS if x['method']==method and x['url']==url)
   r.p(f'Контракт {method} {url}. {e["purpose"]}. Доступ: {e["access"]}.')
   r.p('Параметры: '+e['parameters'])
   if e['body'] is not None:r.code('Пример тела '+method+' '+url,json.dumps(e['body'],ensure_ascii=False,indent=2))
   r.code(f'Ответ {e["status"]}: '+url,json.dumps(e['response'],ensure_ascii=False,indent=2))
   r.p('Ошибки: '+e['errors']+'. Указанные UUID условные; рабочие значения получают из предыдущих ответов.')
 if key=='7':r.table('Матрица доступа',['Операция','guest','user','admin'],matrix,[7,2.1,3.7,3.7])
 if key=='8':r.table('Риски и проверки',['Риск','Мера','Проверка'],[['Подмена роли','Строгая регистрация и роль из БД','Инъекция role отклонена'],['Чужая история','Фильтр userId','404 и пустая коллекция'],['Изменённый токен','HS256, issuer, audience, exp','401'],['Использование после logout','Удаление Session','Повторный JWT отклонён'],['SQL в поиске','Параметры Prisma','Поиск остаётся строкой'],['Подмена картинки','Декодирование и WebP','Текст с image/png отклонён'],['Обход пути файла','Серверное UUID-имя','Имя ../../test не используется'],['Перегрузка входа','Отдельный rate limit','Структурированный 429'],['Продажа сверх остатка','Условное обновление','Один 201 и один 409'],['Повтор отправки','clientKey и fingerprint','Один сохранённый заказ']],[4,6.2,6.3])
 if key=='9':r.table('Ответственность компонентов',['Компонент','Задача','Что ему не передаётся'],[['Routes','URL, метод, middleware','Расчёт заказа'],['Controllers','Код и оболочка JSON','Изменение остатков'],['Services','Предметные проверки','HTML-разметка'],['Prisma/PostgreSQL','Связи и транзакция','Готовая цена от клиента'],['Public','Формы и отображение','Доверенная роль']],[4,6,6.5])
 if key=='10':r.table('Последовательность приёмки',['Шаг','Действие','Ожидание'],[[1,'Установить зависимости и БД','Готовность /api/health'],[2,'Открыть каталог и фильтры','Согласованная выдача'],[3,'Создать аккаунт','Роль user, без хеша'],[4,'Оформить заказ','Цена из БД и изменение stock'],[5,'Повторить с тем же ключом','Старый id'],[6,'Проверить другого пользователя','Нет чужого заказа'],[7,'Загрузить изображение admin','WebP с безопасным именем'],[8,'Выполнить npm test','Две успешные группы'],[9,'Проверить Actions','Реальный результат workflow'],[10,'Установить окружения','Настоящие URL и smoke']],[1.3,7.7,7.5])

for title,text in CONTENT['PRACTICE']:
 if title.startswith('2.1.'):r.head('ГЛАВА 2. ПРАКТИЧЕСКАЯ ЧАСТЬ: РЕАЛИЗАЦИЯ И ПРОВЕРКА',page=True)
 r.head(title,2);r.body(text);key=title.split('.')[1]
 if key=='1':r.table('Каталоги проекта',['Путь','Содержимое'],[['src/routes','HTTP-маршруты'],['src/controllers','Формирование ответов'],['src/services','Каталог, заказ, вход, изображение'],['src/middleware','Проверки и ошибки'],['prisma','Схема, SQL и seed'],['public','Браузерный клиент и SVG'],['tests','Jest и Supertest'],['deploy','Render, systemd, Nginx, обновление'],['docs','Документация и результаты']],[5,11.5])
 if key=='2':r.code('Значимые модели Prisma',source('prisma/schema.prisma',1,108))
 if key=='3':r.fig('screenshots/01-catalog.png','Каталог магазина','Работающий интерфейс с категориями, поиском, ценами и кнопками корзины. Изображения товаров являются собственными SVG-иллюстрациями.',height=14);r.code('Построение серверной выдачи',source('src/services/catalog.js',1,55))
 if key=='4':r.code('Вход и выдача JWT',source('src/services/auth.js',20,45));r.code('Проверка текущего сеанса',source('src/services/auth.js',46,70))
 if key=='5':
  r.code('Оформление с атомарным списанием',source('src/services/orders.js'))
  for file,title in [('04-cart','Корзина с актуальной серверной ценой'),('05-checkout','Форма оформления заказа'),('06-orders','Сохранённая история покупателя')]:r.fig('screenshots/'+file+'.png',title,'Снимок сквозного браузерного сценария на учебных данных. После проверки созданные тестом записи очищены.',height=11)
 if key=='6':r.code('Проверка и перекодирование файла',source('src/services/images.js'));r.fig('screenshots/07-admin.png','Страница управления товарами','Администратор видит остатки, может изменить цену, добавить изображение и скрыть товар.',height=12)
 if key=='7':r.code('Строгие схемы и запрет неизвестных полей',source('src/middleware/validate.js'));r.code('Централизованный ответ на ошибки',source('src/middleware/errors.js'))
 if key=='8':
  r.p(f'Подтверждённый прогон: {TESTS["executedAt"]}; Node.js {TESTS["node"]}; PostgreSQL 17. Модульных тестов: {TESTS["unit"]}; интеграционных: {TESTS["integration"]}; ошибок: 0.')
  for filename,caption in [('jest-unit.json','Модульные проверки Jest'),('jest-integration.json','Интеграционные проверки Supertest')]:
   data=json.loads((DOCS/filename).read_text(encoding='utf-8'));cases=[a for s in data['testResults'] for a in s['assertionResults']]
   assert len(LABELS[filename])==len(cases)
   r.table(caption,['№','Сценарий','Результат'],[[i,LABELS[filename][i-1],'Успешно' if a['status']=='passed' else a['status']] for i,a in enumerate(cases,1)],[1,12.9,2.6])
 if key=='9':r.fig('screenshots/02-mobile.png','Мобильная версия каталога','Проверка при ширине 390 px: навигация, фильтры и карточки перестраиваются, горизонтального переполнения нет.',height=16);r.table('Сквозные проверки браузера',['Сценарий','Результат'],[[LABELS['browser'][x['action']],'Успешно'] for x in BROWSER['records'] if x.get('passed')],[11,5.5])
 if key=='10':
  for filename,caption in [('deploy/internet-shop.service','Служба systemd'),('deploy/nginx.conf','Обратное проксирование Nginx'),('.github/workflows/ci.yml','Workflow автоматической проверки')]:r.code(caption,source(filename))
  r.table('Сравнение вариантов публикации',['Параметр','Render','Ubuntu/VPS'],[['Запуск','Управляемый web service','systemd под отдельным пользователем'],['База','Связанный Render Postgres','Установленная PostgreSQL'],['HTTPS','Управляемая платформа','Nginx и сертификат'],['Файлы','В БД; локальный диск не нужен','Те же данные PostgreSQL'],['Обновление','Blueprint и проверенный commit','Release, миграция, restart, smoke'],['Резервная копия','Экспорт PostgreSQL','pg_dump из update/backup'],['Фактический статус','Ожидается авторизация','Сервер не предоставлен']],[3.7,6.2,6.6])

r.head('ЗАКЛЮЧЕНИЕ',page=True);r.body(CONTENT['CONCLUSION']);r.head('Ограничения и дальнейшее развитие',2,page=True);r.body(CONTENT['FUTURE'])
r.head('СПИСОК ИСПОЛЬЗОВАННЫХ ИСТОЧНИКОВ',page=True)
sources=[('Node.js 24','https://nodejs.org/docs/latest-v24.x/api/'),('Express, обработка ошибок','https://expressjs.com/en/guide/error-handling/'),('Prisma ORM 7','https://www.prisma.io/docs/orm/v7'),('PostgreSQL 17, ограничения','https://www.postgresql.org/docs/17/ddl-constraints.html'),('JWT, RFC 7519','https://www.rfc-editor.org/rfc/rfc7519'),('Argon2id, node-argon2','https://github.com/ranisalt/node-argon2'),('Jest, ES Modules','https://jestjs.io/docs/ecmascript-modules'),('Supertest','https://github.com/forwardemail/supertest'),('Multer','https://expressjs.com/en/resources/middleware/multer/'),('Render Blueprint','https://render.com/docs/blueprint-spec'),('systemd','https://www.freedesktop.org/software/systemd/man/latest/systemd.service.html'),('Nginx proxy','https://nginx.org/en/docs/http/ngx_http_proxy_module.html')]
for i,(name,url) in enumerate(sources,1):p=r.p(f'{i}. {name}. URL: {url} Дата обращения: 09.12.2026.');p.alignment=Align.LEFT;p.paragraph_format.first_line_indent=Cm(0);p.paragraph_format.space_after=Pt(5)
r.p('13. Техническое задание и методические рекомендации ПМ4. ТОО «Колледж Хекслет», Алматы, 2026. Предоставленные документы.')
r.p('14. Техническое задание на учебную практику ПМ4. Internet Shop API. ТОО «Колледж Хекслет», 192 часа, 6 семестр. Предоставленный документ.')
r.head('ПРИЛОЖЕНИЕ А. ПРОВЕРКА И ОБНОВЛЕНИЕ',page=True);r.fig('deployment.png','Подготовленная схема Ubuntu','Схема описывает план установки; фактический сервер не предоставлен.',height=8);r.code('Smoke-проверка после выпуска',source('scripts/smoke.js'));r.body('Перед обновлением записывается SHA и создаётся резервная копия. После миграции и перезапуска проверяются главная страница, БД, каталог, вход и права. Публичный адрес отдельно проверяется через HTTPS; локальный ответ не подтверждает доступность внешнего сервера.')
r.note('Проверка выполняется после запуска или обновления приложения. Для опубликованного экземпляра в SMOKE_BASE_URL указывается его фактический HTTPS-адрес. Успешный локальный smoke подтверждает работу только локального экземпляра и не заменяет проверку Render или Ubuntu.')
r.head('ПРИЛОЖЕНИЕ Б. СОСТОЯНИЕ ПУБЛИКАЦИИ',page=True);r.code('Зафиксированный статус окружений',(DOCS/'deployment-status.json').read_text(encoding='utf-8'))
r.note('В приведённом статусе local.verified относится к локальной проверке, github.pushed подтверждает отправку исходников, а github.actions содержит результат указанного прогона CI. Значение deployed: false означает, что установка на соответствующей площадке ещё не выполнена. После фактического развёртывания необходимо обновить адреса и сведения о проверке. Пароли и токены в этот файл не включаются.')
stats=[r.save('Курсовая_Интернет_магазин_Хасанов_Азиз')]

# Brief practice report: cover plus four focused pages, matching the practice assignment.
p=Report('Отчёт по учебной практике ПМ4. Internet Shop API');p.cover(True)
p.head('1. Цель, задание и результат разработки',page=True)
p.body('''Цель практики: разработать и проверить REST API интернет-магазина с подключённым клиентом, подготовить автоматическую проверку и два способа развёртывания. Работа выполнена по заданию ПМ4, рассчитанному на 192 часа в шестом семестре. Основной стек: JavaScript ES Modules, Node.js 24, Express, Prisma ORM и PostgreSQL.

В проекте «СВОЁ» реализованы каталог с поиском и фильтрами, карточка товара, регистрация и вход, корзина, оформление, собственная история заказов и административная страница. Изменения выполняются через API. Пользователь не передаёт доверенные роль, цену или владельца заказа. Учебные данные включают три категории и восемь товаров с собственными иллюстрациями.

Модель содержит User, Category, Product, Order и OrderItem. Технические Session и ImageAsset обеспечивают отзыв сеанса и сохранность изображений. Полный CRUD реализован для товара; удаление скрывает карточку, сохраняя историю. Сумма заказа вычисляется в целых денежных единицах из серверных цен.''')
p.fig('screenshots/01-catalog.png','Главная страница и каталог','Фактический снимок браузера локального магазина.',height=9)
p.head('2. Выполненные этапы и безопасность',page=True)
p.table('Основные этапы',['Этап','Полученный результат'],[['Проектирование','Модели, ER, 18 контрактов API'],['Реализация','Каталог, CRUD, заказ в транзакции'],['Аутентификация','Argon2id, JWT и Session, logout'],['Интерфейс','Каталог, корзина, формы, история, admin'],['Защита','CORS, Helmet, Rate Limit, строгие схемы'],['Изображения','До 2 МБ; проверка и WebP в PostgreSQL']],[4,12.5])
p.body('''При оформлении проверяется доступность каждой позиции. Условное обновление уменьшает остаток только при достаточном количестве. Ошибка следующей позиции откатывает ранние изменения. Снимки имени и цены сохраняются в OrderItem, поэтому исправление каталога не меняет прошлый заказ.

Вход создаёт JWT на один час и серверную строку Session. Выход удаляет её; повторный запрос со старым токеном получает 401. Клиент очищает sessionStorage и переводит пользователя на вход. У обычного покупателя нет доступа к управлению товарами и чужим заказам.

Изображения проходят ограничения размера и пикселей и фактическое декодирование Sharp. SVG и подмена MIME отклоняются. Пересохранение в WebP и случайное имя устраняют использование исходного пути. Bytes хранятся в PostgreSQL, поэтому перезапуск web service не удаляет картинки.

Маршруты, контроллеры, сервисы и middleware разделены по ответственности. Zod отклоняет неизвестные поля, неверные UUID, отрицательные цены и пустые изменения. Обработчик ошибок возвращает единый JSON и не раскрывает внутренний стек. CORS разрешает только заданные источники, Helmet устанавливает защитные заголовки, вход и регистрация ограничены более строго, чем общий API.

Миграция создаёт таблицы, внешние ключи и уникальные ограничения. Seed можно выполнить повторно без дублирования каталога. Для переноса на другой компьютер предусмотрены lock-файл, .env.example и последовательность установки в README. Рабочие секреты и зависимости не включаются в репозиторий.''')
p.head('3. Проверка, трудности и решения',page=True)
p.body(f'''Прогон Jest: {TESTS['unit']} модульных и {TESTS['integration']} интеграционных теста, ошибок 0. Проверены нормализация корзины, расчёт суммы, пароли, изображения, CRUD, JWT, роли, чужая история, повторный заказ, конкурентная покупка и откат транзакции. Тесты работают с отдельной PostgreSQL, рабочая база не очищается.

Браузерная проверка подтвердила 11 сценариев, включая регистрацию, покупку, logout и административную загрузку изображения. Мобильная версия проверена при 390 px. Результаты и семь скриншотов сохранены в docs. Smoke дополнительно проверяет готовность БД и ответ 401 без токена.''')
p.table('Трудности и принятые решения',['Ситуация','Решение'],[['Два покупателя берут последний товар','Условное уменьшение stock в транзакции'],['Повтор подтверждения при проблеме сети','clientKey и отпечаток тела'],['Разные цены на клиенте и сервере','Стоимость только из PostgreSQL'],['Удаление товара с прежними заказами','active=false и снимок OrderItem'],['Файловый диск Render непостоянный','Изображение хранится в БД'],['Проверка ограничений и прав','Отдельные позитивные и негативные тесты']],[7,9.5])
p.body('''Проверка HTTP включает 200 для чтения, 201 для создания, 400 для неверного ввода, 401 без действующего JWT, 403 без нужной роли и 404 для отсутствующего ресурса. Дополнительно проверены 409 при конфликте, 413 для слишком большого файла и 429 при превышении частоты запросов.

В ходе браузерного сценария создаётся отдельный покупатель, оформляется заказ, затем администратор загружает изображение и меняет товар. После проверки собственные тестовые записи удаляются, остатки восстанавливаются. Комиссия может повторить действия через интерфейс и коллекцию Postman; реальные пароли берутся только из локального файла доступа.''')
p.head('4. Развёртывание, сравнение и вывод',page=True)
p.table('Подготовленные способы установки',['Свойство','Render','Ubuntu'],[['Процесс','Управляемый web service','systemd'],['Прокси и HTTPS','Платформа','Nginx и сертификат'],['Миграция','start-deploy','Скрипт выпуска'],['Обновление','Проверенный push','Новый release и restart'],['Контроль','/api/health и smoke','journalctl, health и smoke'],['Доступность','Зависит от платформы и плана','Зависит от сервера и настройки']],[3.3,6.6,6.6])
p.fig('deployment.png','Схема будущей установки на Ubuntu','На схеме показаны сетевой путь и управление процессом; установка не выполнена.',height=5)
p.body('''GitHub Actions подготовлен для установки, генерации Prisma и проверки при push. Render Blueprint содержит web service, PostgreSQL, переменные окружения и health-check. Для Ubuntu подготовлены служба, Nginx, резервное копирование и обновление с возвратом прежнего кода при неуспешном smoke.

Исходный код отправлен в GitHub-репозиторий Terractov-zlo/coursework-Khasnov-Aziz; первый прогон Actions завершился успешно. Render пока не подключён. Владелец сообщил, что Ubuntu-сервера нет, поэтому адрес Linux-установки отсутствует. Подготовленные конфигурации не отмечаются как состоявшееся развёртывание.

После подключения Render необходимо запустить Blueprint, выполнить smoke по настоящему HTTPS-адресу и сохранить URL и SHA. Для Ubuntu дополнительно нужны SSH, sudo и домен. Пароли и ключи в отчёт не включаются.

Локальная реализация и функциональная проверка выполнены. Для полной сдачи остаются подтверждённые внешние установки и демонстрация их работы. Сравнение выше относится к подготовленным процедурам, а не к измерениям двух уже работающих серверов.''')
stats.append(p.save('Отчет_по_практике_Интернет_магазин_Хасанов_Азиз'))
(DOCS/'reports-build.json').write_text(json.dumps(stats,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps(stats,ensure_ascii=False,indent=2))
