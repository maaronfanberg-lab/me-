import math, cmath, json
# theta via Stirling series
def theta(t): return t/2*math.log(t/(2*math.pi)) - t/2 - math.pi/8 + 1/(48*t) + 7/(5760*t**3) + 31/(80640*t**5)
# Method A: Euler-Maclaurin zeta on critical line
B=[1/6,-1/30,1/42,-1/30,5/66,-691/2730,7/6,-3617/510,43867/798,-174611/330]
def zeta_em(s,N):
    S=sum(n**(-s) for n in range(1,N))
    S+=N**(1-s)/(s-1)+N**(-s)/2
    term=s*N**(-s-1); fact=2
    for k in range(1,len(B)+1):
        S+=B[k-1]/fact*term
        term*= (s+2*k-1)*(s+2*k)/N**2; fact*=(2*k+1)*(2*k+2)
    return S
def ZA(t):
    s=complex(.5,t); z=zeta_em(s,int(max(40,t))+10)
    return (cmath.exp(1j*theta(t))*z).real
# Method B: Riemann-Siegel with C0,C1,C2
def ZB(t):
    a=math.sqrt(t/(2*math.pi)); N=int(a); p=a-N
    S=2*sum(math.cos(theta(t)-t*math.log(n))/math.sqrt(n) for n in range(1,N+1))
    c=math.cos(2*math.pi*p)
    C0=math.cos(2*math.pi*(p*p-p-1/16))/c
    # derivatives numerically for C1,C2
    f=lambda q: math.cos(2*math.pi*(q*q-q-1/16))/math.cos(2*math.pi*q)
    h=1e-3
    d3=(f(p+2*h)-2*f(p+h)+2*f(p-h)-f(p-2*h))/(2*h**3)
    C1=-d3/(96*math.pi**2)
    d2=(f(p+h)-2*f(p)+f(p-h))/h**2
    d6=None
    C2=d2/(64*math.pi**2)  # leading part of C2 (dominant term)
    R=C0 + C1*a**-1 
    return S+(-1)**(N-1)*a**-0.5*R
def zeros(Z,count):
    out=[];t=10.0;dt=0.02;prev=Z(t)
    while len(out)<count:
        t2=t+dt;v=Z(t2)
        if prev*v<0:
            lo,hi=t,t2
            for _ in range(60):
                m=(lo+hi)/2
                if Z(lo)*Z(m)<=0: hi=m
                else: lo=m
            out.append((lo+hi)/2)
        t,prev=t2,v
    return out
za=zeros(ZA,128); zb=zeros(ZB,128)
print('A',za[:5]); print('B',zb[:5])
print('max |A-B|',max(abs(x-y) for x,y in zip(za,zb)))
known=[14.134725142,21.022039639,25.010857580,30.424876126,32.935061588,37.586178159,40.918719012,43.327073281,48.005150881,49.773832478]
print('max |A-known|',max(abs(x-y) for x,y in zip(za,known)))
# pi via Machin, e via series
def pidig(n):
    D=10**(n+10)
    def arctan_inv(x):
        s=0;t=D//x;k=1;sign=1;x2=x*x
        while t: s+=sign*(t//k); t//=x2; k+=2; sign=-sign
        return s
    return str(4*(4*arctan_inv(5)-arctan_inv(239)))[:n]
def edig(n):
    D=10**(n+10); s=0;t=D;k=0
    while t: s+=t;k+=1;t//=k
    return str(s)[:n]
pi=pidig(1025);e=edig(1025)
print(pi[:15],e[:15])
sv=[1]*20000;pr=[]
for i in range(2,20000):
    if sv[i]:
        pr.append(i)
        for j in range(i*i,20000,i): sv[j]=0
json.dump({'zeta':[round(x,8) for x in za],'pi':pi,'e':e,'primes':pr[:1024]},open('consts.json','w'))
