with open('messages/ar.json', 'rb') as f:
    raw = f.read()

content = raw.decode('utf-8')
lines = content.splitlines(keepends=True)  # يحتفظ بـ \r\n

# السطور 1-based: 3047, 3048, 3049 -> 0-based: 3046, 3047, 3048
print('Before fix:')
for i in [3046, 3047, 3048, 3049]:
    print(f'  {i+1}:', repr(lines[i]))

# السطر 3047: أضف فاصلة قبل نهاية السطر
lines[3046] = lines[3046].rstrip('\r\n') + ',\r\n'
# السطر 3048: غيّر '}' إلى '},'
lines[3047] = lines[3047].rstrip('\r\n') + ',\r\n'
# السطر 3049: غيّر '},' إلى '}'
lines[3048] = lines[3048].rstrip('\r\n').rstrip(',') + '\r\n'

print('After fix:')
for i in [3046, 3047, 3048, 3049]:
    print(f'  {i+1}:', repr(lines[i]))

content = ''.join(lines)
with open('messages/ar.json', 'wb') as f:
    f.write(content.encode('utf-8'))

print('Done')
