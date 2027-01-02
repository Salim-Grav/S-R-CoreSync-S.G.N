with open('messages/ar.json', 'r', encoding='utf-8') as f:
    content = f.read()

old = '''          "taskDueRequired": "تاريخ التسليم مطلوب عند تحديد عنوان المهمة",
          "openOfficeWorkspace": "افتح مساحة عمل المكتب"
        }
      },
      "offices": {'''

new = '''          "taskDueRequired": "تاريخ التسليم مطلوب عند تحديد عنوان المهمة",
          "openOfficeWorkspace": "افتح مساحة عمل المكتب"
        },
        "offices": {'''

if old in content:
    content = content.replace(old, new, 1)
    with open('messages/ar.json', 'w', encoding='utf-8') as f:
        f.write(content)
    print('REPLACED SUCCESSFULLY')
else:
    print('PATTERN NOT FOUND')
    idx = content.find('openOfficeWorkspace')
    if idx >= 0:
        print('Context around openOfficeWorkspace:')
        print(repr(content[idx-100:idx+200]))
