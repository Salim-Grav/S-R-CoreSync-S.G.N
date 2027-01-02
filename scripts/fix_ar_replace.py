with open('messages/ar.json', 'rb') as f:
    raw = f.read()

content = raw.decode('utf-8')

# النمط الموجود في ar.json (مع CRLF)
old = '''          "taskDueRequired": "تاريخ التسليم مطلوب عند تحديد عنوان المهمة",
          "openOfficeWorkspace": "افتح مساحة عمل المكتب"
        }
      },
      "offices": {'''

# النمط المطلوب (مثل en.json)
new = '''          "taskDueRequired": "تاريخ التسليم مطلوب عند تحديد عنوان المهمة",
          "openOfficeWorkspace": "افتح مساحة عمل المكتب"
        },
        "offices": {'''

count = content.count(old)
print(f'Found {count} occurrence(s) of the pattern')

if count == 1:
    content = content.replace(old, new, 1)
    with open('messages/ar.json', 'wb') as f:
        f.write(content.encode('utf-8'))
    print('REPLACED SUCCESSFULLY')
else:
    print('Pattern not found exactly once')
    # Debug
    idx = content.find('openOfficeWorkspace')
    if idx >= 0:
        print('Context:')
        print(repr(content[idx-50:idx+200]))
