with open('messages/ar.json', 'r', encoding='utf-8') as f:
    lines = f.readlines()

# السطور 1-based: 3047, 3048, 3049 -> 0-based: 3046, 3047, 3048
# السطر 3047: أضف فاصلة في النهاية
lines[3046] = lines[3046].rstrip('\n') + ',\n'
# السطر 3048: غيّر '}' إلى '},'
lines[3047] = lines[3047].rstrip('\n') + ',\n'
# السطر 3049: غيّر '},' إلى '}'
lines[3048] = lines[3048].rstrip('\n').rstrip(',') + '\n'

with open('messages/ar.json', 'w', encoding='utf-8') as f:
    f.writelines(lines)

print('Done')
