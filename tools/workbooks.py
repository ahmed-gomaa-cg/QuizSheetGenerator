from pathlib import Path
from openpyxl import Workbook, load_workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

students = [('00240123', 'أحمد محمد علي إبراهيم', 'A', 3),
            ('00240124', 'Sara Ahmed', 'A', 4),
            ('00240125', 'مريم Ali حسن', 'B', 3),
            ('00240126', 'Omar Hassan', 'A', 3)]

example = [('000101', 'Maya Reed', 'A', 1, 'IT', 'Data Structures'),
           ('000102', 'Noah Lake', 'A', 1, 'IT', 'Data Structures'),
           ('000103', 'Lina Stone', 'A', 2, 'IT', 'Data Structures'),
           ('000104', 'Adam Park', 'B', 1, 'IT', 'Data Structures'),
           ('000101', 'Maya Reed', 'A', 1, 'BA', 'Business Analytics'),
           ('000105', 'Ava Hill', 'B', 2, 'BA', 'Business Analytics')]
headers = ['ID', 'Student Name', 'Group', 'Section', 'College', 'Course Name']
for path, rows in [('assets/Students.xlsx', []), ('MultiCourse.xlsx', example), ('Sample.xlsx', students)]:
    if path == 'Sample.xlsx' and Path(path).exists():
        continue  # Keep the original four-column fixture.
    columns = headers[:4] if path == 'Sample.xlsx' else headers
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = 'Students'
    sheet.freeze_panes = 'A2'
    sheet.sheet_view.showGridLines = True
    sheet.append(columns)
    for i, width in enumerate([20, 42, 16, 16, 16, 34][:len(columns)], 1):
        sheet.column_dimensions[get_column_letter(i)].width = width
    sheet.column_dimensions['A'].number_format = '@'
    sheet.row_dimensions[1].height = 30
    for cell in sheet[1]:
        cell.font = Font(name='Calibri', bold=True, color='FFFFFF', size=12)
        cell.fill = PatternFill('solid', fgColor='12594F')
        cell.alignment = Alignment(horizontal='center', vertical='center')
    for i, row in enumerate(rows, 2):
        sheet.append(row)
        sheet.row_dimensions[i].height = 25
        sheet[f'A{i}'].number_format = '@'
        for cell in sheet[i]:
            cell.alignment = Alignment(vertical='center', horizontal='center')
            if i % 2 == 0:
                cell.fill = PatternFill('solid', fgColor='EAF6F3')
    workbook.save(path)
    check = load_workbook(path).active
    assert check.column_dimensions['A'].number_format == '@'
    assert list(check.values) == [tuple(columns), *rows]
