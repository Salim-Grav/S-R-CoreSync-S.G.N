# -*- coding: utf-8 -*-
import json

with open('messages/ar.json', 'rb') as f:
    raw = f.read()

content = raw.decode('utf-8')

# التحقق من نوع نهاية السطر
has_crlf = '\r\n' in content
print(f'CRLF detected: {has_crlf}')

# النمط الموجود في ar.json (مع CRLF)
if has_crlf:
    old = '''          "openOfficeWorkspace": "افتح مساحة عمل المكتب"\r\n        }\r\n      },\r\n      "offices": {'''
    new = '''          "openOfficeWorkspace": "افتح مساحة عمل المكتب",\r\n        },\r\n        "offices": {'''
else:
    old = '''          "openOfficeWorkspace": "افتح مساحة عمل المكتب"\n        }\n      },\n      "offices": {'''
    new = '''          "openOfficeWorkspace": "افتح مساحة عمل المكتب",\n        },\n        "offices": {'''

count = content.count(old)
print(f'Found {count} occurrence(s) of the pattern')

if count == 1:
    content = content.replace(old, new, 1)
    with open('messages/ar.json', 'wb') as f:
        f.write(content.encode('utf-8'))
    print('REPLACED SUCCESSFULLY')
    
    # التحقق من صحة JSON
    try:
        with open('messages/ar.json', 'r', encoding='utf-8') as f:
            json.load(f)
        print('JSON is valid')
    except json.JSONDecodeError as e:
        print(f'JSON INVALID: {e}')
else:
    print('Pattern not found exactly once')
    idx = content.find('openOfficeWorkspace')
    if idx >= 0:
        print('Context:')
        print(repr(content[idx-50:idx+200]))
