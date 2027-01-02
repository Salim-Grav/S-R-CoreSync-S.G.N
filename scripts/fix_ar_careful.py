with open('messages/ar.json', 'rb') as f:
    raw = f.read()

content = raw.decode('utf-8')

old = '''          "taskDueRequired": "تاريخ التسليم مطلوب عند تحديد عنوان المهمة",
          "openOfficeWorkspace": "افتح مساحة عمل المكتب"
        }
      },
      "offices": {'''

new = '''          "taskDueRequired": "تاريخ التسليم مطلوب عند تحديد عنوان المهمة",
          "openOfficeWorkspace": "افتح مساحة عمل المكتب"
        },
        "offices": {'''

count = content.count(old)
print(f'Found {count} occurrence(s)')

if count == 1:
    content = content.replace(old, new, 1)
    with open('messages/ar.json', 'wb') as f:
        f.write(content.encode('utf-8'))
    print('REPLACED SUCCESSFULLY')
else:
    print('Pattern not found exactly once')
