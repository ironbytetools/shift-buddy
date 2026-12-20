import re,sys
D=sys.argv[1] if len(sys.argv)>1 else '/home/claude/dsys'
c=open(f'{D}/components.css').read()
c=re.sub(r'/\*.*?\*/','',c,flags=re.S)
bad=0
for i,l in enumerate(c.split('\n'),1):
    for m in re.findall(r'#[0-9a-fA-F]{3,8}\b',l):
        print(f'components.css:{i} literal color {m}');bad+=1
    for m in re.findall(r'(?<![\w.-])(\d+)px',l):
        if int(m)>=40 and 'var(--' not in l.split(m+'px')[0][-12:]:
            print(f'components.css:{i} layout px {m}px: {l.strip()[:90]}');bad+=1
t=open(f'{D}/tokens.css').read()
for name in re.findall(r'\[data-theme="(\w+)"\]',t):
    pass
base=set(re.findall(r'(--color-[\w-]+):',t.split('[data-theme="light"]')[0]))
for th in ('light','hc'):
    blk=re.search(r'\[data-theme="%s"\]\{(.*?)\n\}'%th,t,re.S).group(1)
    miss=[k for k in base if k+':' not in blk and k not in('--color-on-danger',) and k not in ('--color-bg-stripe',)]
    print(th,'missing color tokens vs dark:',miss)
def lum(h):
    h=h.lstrip('#');r,g,b=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    f=lambda c:c/12.92 if c<=.03928 else ((c+.055)/1.055)**2.4
    return .2126*f(r)+.7152*f(g)+.0722*f(b)
def cr(a,b):
    x,y=sorted([lum(a),lum(b)],reverse=True);return (x+.05)/(y+.05)
def block(name):
    if name=='dark':s=t.split(':root{',1)[1].split('[data-theme="light"]')[0]
    else:s=re.search(r'\[data-theme="%s"\]\{(.*?)\n\}'%name,t,re.S).group(1)
    return dict(re.findall(r'(--color-[\w-]+):(#[0-9a-fA-F]{6})',s))
surf=['bg-base','bg-raised','bg-sunken','bg-hover','bg-selected','bg-selected-hover','bg-stripe','bg-row-hover','bg-added','bg-removed']
dark=block('dark')
for th in ('dark','light','hc'):
    d=dict(dark);d.update(block(th))
    for f in ('text','text-muted','accent','success','warning','danger','info'):
        for s in surf:
            r=cr(d['--color-'+f],d['--color-'+s])
            if r<4.5:
                print(f'{th}: {f} on {s} is {r:.2f}:1, below 4.5');bad+=1
    for fg,bg in (('on-accent','accent'),('on-danger','danger')):
        r=cr(d['--color-'+fg],d['--color-'+bg])
        if r<4.5:
            print(f'{th}: {fg} on {bg} is {r:.2f}:1, below 4.5');bad+=1
print('lint problems:',bad)
sys.exit(1 if bad else 0)
