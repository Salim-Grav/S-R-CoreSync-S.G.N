with open('messages/ar.json', 'r', encoding='utf-8') as f:
    content = f.read()

# النمط الموجود في ar.json (السطور 3046-3050)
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
    with open('messages/ar.json', 'w', encoding='utf-8') as f:
        f.write(content)
    print('REPLACED SUCCESSFULLY')
else:
    print('Pattern not found exactly once, showing context:')
    idx = content.find('openOfficeWorkspace')
    if idx >= 0:
        print(repr(content[idx-80:idx+200]))
