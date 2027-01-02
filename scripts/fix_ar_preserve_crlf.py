# -*- coding: utf-8 -*-
import json

with open('messages/ar.json', 'rb') as f:
    raw = f.read()

content = raw.decode('utf-8')
lines = content.splitlines(keepends=True)

# السطر 3047 (index 3046): أضف فاصلة قبل نهاية السطر مع الحفاظ على CRLF
# السطر 3048 (index 3047): غيّر } إلى },
# السطر 3049 (index 3048): غيّر }, إلى }

for i, line in enumerate(lines):
    if i == 3046:  # السطر 3047
        print(f'Line {i+1} before: {repr(line)}')
        # احتفظ بنهاية السطر الأصلية (\r\n أو \n)
        ending = '\r\n' if line.endswith('\r\n') else '\n'
        lines[i] = line.rstrip('\r\n') + '",' + ending
    elif i == 3047:  # السطر 3048
        print(f'Line {i+1} before: {repr(line)}')
        lines[i] = line.replace('}', '},', 1)
    elif i == 3048:  # السطر 3049
        print(f'Line {i+1} before: {repr(line)}')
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
