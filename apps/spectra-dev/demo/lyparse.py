# Minimal LilyPond-subset parser for Mutopia's Clair de lune (english note names, \relative, \parallelMusic)
import re,sys,json
from fractions import Fraction as Fr
STEP={'c':0,'d':1,'e':2,'f':3,'g':4,'a':5,'b':6};SEMI=[0,2,4,5,7,9,11]
def lex(src):
    src=re.sub(r'%\{.*?%\}','',src,flags=re.S);src=re.sub(r'%[^\n]*','',src)
    toks=re.findall(r'\d+/\d+(?=\s*\{)|"[^"]*"|<<|>>|\\[A-Za-z]+|#\'\([^)]*\)|#[^\s{}]+|[a-z]+[\',]*[0-9]*\.*(?:\*\d+(?:/\d+)?)*|\d+\.*(?:\*\d+(?:/\d+)?)*|[<>{}~|()\[\]]|[_^-]+|\\\(|\\\)|\\[<>!]|=|\S',src)
    return toks
NOARG={'stemUp','stemDown','stemNeutral','tieUp','tieDown','tieNeutral','slurUp','slurDown','phrasingSlurUp','dynamicUp','dynamicDown','cu','cl','lu','oflat','pp','p','mp','mf','f','ff','arpeggio','newSpacingSection','myExplicitBreak','myExplicitPageBreak','sustainOn','sustainOff','mergeDifferentlyDottedOn','sd','su','sv','break','pageBreak','italic','whiteout','small','minor','major','sf','sfz','fermata','accent','tenuto','staccato','marcato','ppp','pppp','cresc','dim','decresc','noBeam','autoBeamOff','autoBeamOn','voiceOne','voiceTwo','oneVoice','dynamicNeutral','bold','teeny'}
NOTE=re.compile(r"^([a-g])((?:ss|s|ff|f|x)?)([',]*)((?:\d+)?)(\.*)((?:\*\d+(?:/\d+)?)*)$")
DUR=re.compile(r"^(\d+)(\.*)((?:\*\d+(?:/\d+)?)*)$")
def durval(num,dots,mult):
    d=Fr(1,int(num));x=d
    for _ in dots: x/=2;d+=x
    for m in re.findall(r'\*(\d+)(?:/(\d+))?',mult): d*=Fr(int(m[0]),int(m[1] or 1))
    return d
class Voice:
    def __init__(s,ref):s.ref=ref;s.t=Fr(0);s.dur=Fr(1,4);s.notes=[];s.bars=[];s.barstart=Fr(0);s.tiepend=set();s.scale=Fr(1)
def absP(name,acc,marks,ref):
    # ref = (step_abs, midi); choose octave so diatonic distance <=3
    st=STEP[name];rstep=ref[0];base=rstep-(rstep%7)
    cands=[base-7+st,base+st,base+7+st];step=min(cands,key=lambda c:(abs(c-rstep),c<rstep))
    step+=7*marks.count("'")-7*marks.count(',')
    a={'':0,'s':1,'ss':2,'f':-1,'ff':-2,'x':2}[acc];midi=12*(step//7)+SEMI[step%7]+a+12
    return (step,midi)
def parse_voice_tokens(toks,v):
    i=0
    def note_event(pitches,d,tie):
        start=v.t
        for p in pitches:
            hit=None
            if p in v.tiepend:
                for n in reversed(v.notes):
                    if n['m']==p and n['s']+n['d']==start: hit=n;break
            if hit: hit['d']+=d
            else: v.notes.append({'s':start,'d':d,'m':p})
        v.tiepend=set(pitches) if tie else set()
        v.t+=d
    while i<len(toks):
        t=toks[i];i+=1
        if t=='|': v.bars.append(v.t-v.barstart);v.barstart=v.t;continue
        if t in ('(',')','[',']','\\(','\\)','\\<','\\>','\\!','{','}','=') or re.fullmatch(r'[_^-]+',t):
            if t in ('-','--','-.','->','-^','-_') : pass
            continue
        if t=='~': 
            # tie applies to last event
            last=[n['m'] for n in v.notes if n['s']+n['d']==v.t]
            v.tiepend=set(last);continue
        if t.startswith('"') or t.startswith('#'): continue
        if t.startswith('\\'):
            c=t[1:]
            if c=='tuplet':
                n,m=toks[i].split('/');i+=1
                # find matching brace
                assert toks[i]=='{';depth=0;j=i
                while True:
                    if toks[j]=='{':depth+=1
                    if toks[j]=='}':depth-=1
                    if depth==0:break
                    j+=1
                inner=toks[i+1:j];i=j+1
                old=v.scale;v.scale=old*Fr(int(m),int(n));parse_voice_tokens(inner,v);v.scale=old;continue
            if c in ('clef',):i+=1;continue
            if c=='key':i+=2;continue
            if c in ('tempo','barNumberCheck','ottava'):
                if i<len(toks) and (toks[i].startswith('"') or toks[i].startswith('#')):i+=1
                continue
            if c=='once':continue
            if c=='override':
                while toks[i]!='=':i+=1
                i+=2;continue
            if c=='markup':
                while i<len(toks) and toks[i].startswith('\\'):i+=1
                i+=1;continue
            if c=='change':i+=3;continue
            if c=='times':continue
            continue
        if t=='<<':
            # simultaneous branches { } { } >>
            branches=[];
            while toks[i]!='>>':
                if toks[i]!='{':
                    j=i
                    while toks[j] not in ('{','>>'):j+=1
                    branches.append(toks[i:j]);i=j;continue
                depth=0;j=i
                while True:
                    if toks[j]=='{':depth+=1
                    if toks[j]=='}':depth-=1
                    if depth==0:break
                    j+=1
                branches.append(toks[i+1:j]);i=j+1
            i+=1;t0=v.t;ref0=v.ref;ends=[];refs=[]
            for b in branches:
                v.t=t0;v.ref=ref0;parse_voice_tokens(b,v);ends.append(v.t);refs.append(v.ref)
            v.t=max(ends);v.ref=refs[0];continue
        if t=='<':
            ps=[];ref=v.ref;first=None
            while toks[i]!='>':
                m=NOTE.match(toks[i]);i+=1
                if not m: continue
                ap=absP(m.group(1),m.group(2),m.group(3),ref);ref=ap;ps.append(ap[1])
                if first is None:first=ap
            i+=1
            d=None
            if i<len(toks):
                m=DUR.match(toks[i])
                if m: d=durval(*m.groups());i+=1
            if d is not None:v.dur=d
            v.ref=first;note_event(ps,v.dur*v.scale,False);continue
        m=NOTE.match(t)
        if m and m.group(1)!='r' :
            name,acc,marks,num,dots,mult=m.groups()
            if num: v.dur=durval(num,dots,mult)
            ap=absP(name,acc,marks,v.ref);v.ref=ap;note_event([ap[1]],v.dur*v.scale,False);continue
        m=re.match(r"^([rs])((?:\d+)?)(\.*)((?:\*\d+(?:/\d+)?)*)$",t)
        if m:
            if m.group(2): v.dur=durval(m.group(2),m.group(3),m.group(4))
            v.t+=v.dur*v.scale;v.tiepend=set();continue
        # unknown token
        raise ValueError('unknown token '+repr(t)+' near '+' '.join(toks[max(0,i-8):i+3]))
def ref_of(s):  # \relative c' etc -> (step,midi) of that c
    marks=s[1:];o=marks.count("'")-marks.count(',');step=7*(3+o);return (step,12*(step//7)+12)
def blocks(src):
    out=[];pos=0
    while True:
        k=src.find("\\parallelMusic",pos)
        if k<0:break
        b=src.index('{',k);depth=0;j=b
        while True:
            if src[j]=='{':depth+=1
            elif src[j]=='}':
                depth-=1
                if depth==0:break
            j+=1
        body=src[b+1:j];after=src[j:j+400]
        rels=re.findall(r'\\relative ([a-g][\',]*) \\(\w+)',after)
        out.append((body,{name:r for r,name in rels}));pos=j
    return out
if __name__=='__main__':
    src=open(sys.argv[1]).read();nb=int(sys.argv[2])
    names=['rhUpRed','rhDownGreen','lhUpBlue','lhDownGrey'];allnotes=[];offset=Fr(0);report=[]
    for bi,(body,rels) in enumerate(blocks(src)[:nb]):
        toks=lex(body)
        # split into bars, distribute round-robin to the 4 voices
        bars=[];cur=[]
        for t in toks:
            if t=='|':bars.append(cur);cur=[]
            else:cur.append(t)
        if any(x.strip() for x in cur):bars.append(cur)
        vs=[Voice(ref_of(rels[n])) for n in names]
        for k,b in enumerate(bars):
            v=vs[k%4];v0=v.t;parse_voice_tokens(b+['|'],v)
        lens=[[str(x) for x in v.bars] for v in vs]
        report.append({'block':bi,'bars':len(bars)//4,'voice_bar_lengths_distinct':[sorted(set(l)) for l in lens]})
        for vi,v in enumerate(vs):
            for n in v.notes: allnotes.append({'s':float((offset+n['s'])*8),'d':float(n['d']*8),'m':n['m'],'v':vi,'b':bi})
        offset+=max(v.t for v in vs)
    json.dump(allnotes,open(sys.argv[3],'w'))
    print(json.dumps(report));print('notes',len(allnotes),'eighths',float(offset*8))
