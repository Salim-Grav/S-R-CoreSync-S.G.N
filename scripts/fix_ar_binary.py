with open('messages/ar.json', 'rb') as f:
    raw = f.read()

content = raw.decode('utf-8')
lines = content.split('\n')  # يحتفظ بـ \r في نهاية كل سطر

# السطور 1-based: 3047, 3048, 3049 -> 0-based: 3046, 3047, 3048
print('Before fix:')
print('  3047:', repr(lines[3046]))
print('  3048:', repr(lines[3047]))
print('  3049:', repr(lines[3048]))

# السطر 3047: أضف فاصلة قبل \r
lines[3046] = lines[3046].rstrip('\r') + ',\r\n'
# السطر 3048: غيّر '}' إلى '},'
lines[3047] = lines[3047].rstrip('\r') + ',\r\n'
# السطر 3049: غيّر '},' إلى '}'
lines[3048] = lines[3048].rstrip('\r').rstrip(',') + '\r\n'

print('After fix:')
print('  3047:', repr(lines[3046]))
print('  3048:', repr(lines[3047]))
print('  3049:', repr(lines[3048]))

content = '\n'.join(lines)
with open('messages/ar.json', 'wb') as f:
    f.write(content.encode('utf-8'))

print('Done')
