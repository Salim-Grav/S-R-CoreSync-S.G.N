# -*- coding: utf-8 -*-
import json

with open('messages/ar.json', 'rb') as f:
    raw = f.read()

content = raw.decode('utf-8')
lines = content.splitlines(keepends=True)

# العثور على السطور التي تحتاج تعديل
# السطر 3047 (index 3046): "openOfficeWorkspace": "افتح مساحة عمل المكتب"  -> أضف فاصلة
# السطر 3048 (index 3047):         }  -> غيّر إلى },
# السطر 3049 (index 3048):       },  -> غيّر إلى }

for i, line in enumerate(lines):
    if i == 3046:  # السطر 3047 (0-indexed)
        print(f'Line {i+1}: {repr(line)}')
        # أضف فاصلة قبل نهاية السطر (قبل \r\n أو \n)
        if line.rstrip('\r\n').endswith('"'):
            lines[i] = line.rstrip('\r\n') + '",\n'
    elif i == 3047:  # السطر 3048
        print(f'Line {i+1}: {repr(line)}')
        # غيّر } إلى },
        lines[i] = line.replace('}', '},', 1)
    elif i == 3048:  # السطر 3049
        print(f'Line {i+1}: {repr(line)}')
        # غيّر }, إلى }
        lines[i] = line.replace('},', '}', 1)

new_content = ''.join(lines)

with open('messages/ar.json', 'wb') as f:
    f.write(new_content.encode('utf-8'))

print('REPLACED SUCCESSFULLY')

# التحقق من صحة JSON
try:
    with open('messages/ar.json', 'r', encoding='utf-8') as f:
        json.load(f)
    print('JSON is valid')
except json.JSONDecodeError as e:
    print(f'JSON INVALID: {e}')
