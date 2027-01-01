"""Thalassa independent engineering checks.

Run python scripts/t_marine_validate.py --out /path/to/evidence (NumPy, SciPy,
Node 22+). The --observations flag accepts a captured JSON to omit the Node
stage. No reference routine below takes any data from the model except inputs.
"""
from __future__ import annotations
import argparse
from collections import defaultdict
import json
import math
from pathlib import Path
import platform
import subprocess
import sys
import time

import numpy as np
import scipy
from scipy.integrate import quad
from scipy.optimize import brentq, least_squares, minimize_scalar

ROOT = Path(__file__).resolve().parents[1]
PI = math.pi
G = 9.80665


def film(p):
    """Closed axial parabola, adaptive quadrature, bounded peak search."""
    r = p['diameter'] / 2000
    c = p['clearance'] / 2000
    length = 2 * r * p['ratio']
    e = p['ecc']
    mu_u = p['viscosity'] * p['rpm'] * 2 * PI / 60 * r

    def h(t):
        return c + c * e * math.cos(t)

    def pressure(t):
        return 3 * length**2 / 4 * mu_u / r * c * e * math.sin(t) / h(t)**3

    def component(fn):
        return -r * length * (2/3) * quad(lambda t: pressure(t) * fn(t), 0, PI)[0]

    fx, fy = component(math.cos), component(math.sin)
    pmax = -minimize_scalar(lambda t: -pressure(t), bounds=(0, PI), method='bounded',
                            options={'xatol': 1e-12}).fun
    drag = quad(lambda t: mu_u * r * length / h(t), 0, 2*PI)[0]
    return dict(fx=fx, fy=fy, capacity=math.hypot(fx, fy), hMin=h(PI)*1e6,
                mid=pressure(PI/2)/1e6, pMax=pmax/1e6, quarter=.75, drag=drag)


def shaft(p):
    """Free-end beam by Macaulay brackets, continuous energy and inertia.

    Unknowns are three seat reactions, initial vertical offset and slope.
    No assembled element stiffness matrices or gravity-work substitution.
    """
    E, nu, rho = 206000., .30, 7850.
    length = p['length'] + p['tailLength']
    d = p['diameter']
    k = p['stiffness']
    EI = E * PI * d**4/64
    dm = rho * PI * d**2/4 * 1e-9
    q = -dm * G
    seats = length * np.array([p['front'], p['bearingPosition'], p['rear']])
    tip_mass = p['propMass']

    def solve(load, lift):
        tip = load + tip_mass*G
        rhs = [-q*length+tip, -q*length**2/2+tip*length]
        mat = [[1, 1, 1, 0, 0], [*seats, 0, 0]]
        for i, s in enumerate(seats):
            row = np.maximum(0, s-seats)**3/(6*EI)
            row[i] += 1/k
            mat.append([*row, 1, s])
            rhs.append((lift if i==1 else 0)-q*s**4/(24*EI))
        a = np.linalg.solve(np.array(mat), np.array(rhs))
        reactions = a[:3]
        def y(x):
            b = np.maximum(0, x-seats)
            return a[3] + a[4]*x + q*x**4/(24*EI) + reactions @ (b**3)/(6*EI)
        def m(x):
            return q*x*x/2 + reactions @ np.maximum(0, x-seats)
        return reactions, y, m

    r, y, _ = solve(p['load'], p['offset'])
    f, trial, moment = solve(0., 0.)
    twice_energy = quad(lambda x: moment(x)**2/EI, 0, length, points=seats)[0] + f @ f / k
    inertia = quad(lambda x: trial(x)**2 * dm, 0, length, points=seats)[0] + tip_mass*trial(length)**2
    critical = math.sqrt(1000 * twice_energy/inertia) * 60/(2*PI)
    kt = 2*EI/(2*(1+nu)*1000*length)
    eigs = np.linalg.eigvals(np.diag([1/3.8, 1/5.6]) @ (kt*np.array([[1, -1], [-1, 1]])))
    return dict(r1=r[0], r2=r[1], r3=r[2], tip=y(length), critical=critical, shaftMass=dm*length,
                torsional=math.sqrt(max(eigs))/(2*PI), power=2*PI*6*p['torque']/1000,
                twist=math.degrees(p['torque']/kt), balance=0., momentResidual=0.,
                extension=12e-6*length*(p['temp']-20),
                hotClearance=p['clearance'] + (p['clearance']+d)*18e-6*(p['sleeveTemp']-20)
                - d*12e-6*(p['temp']-20))


def taper(p):
    """Independent integral for continuously tapered shaft."""
    A, L = 1800., 3000.
    def d(x):
        return 65+45*min(x/A, 1)
    g = 206000/(2*1.30)
    mass = 7850e-9 * quad(lambda x: PI*d(x)**2/4, 0, L, points=[A])[0]
    phi = p['torque']*1000 * quad(lambda x: 32/(PI*g*d(x)**4), 0, L, points=[A], epsabs=1e-18)[0]
    return dict(shaftMass=mass, twist=math.degrees(phi))


def derivative(fn, a, rate, step=.00028):
    """Five-point central differences with independent angular samples."""
    ll, l, m, r, rr = (fn(a+j*step) for j in range(-2,3))
    v = (ll-8*l+8*r-rr)*rate/(12*step)
    acc = (-ll+16*l-30*m+16*r-rr)*(rate/step)**2/12
    return m, v, acc


def slider(p):
    r, length, a = p['radius'], p['rod'], math.radians(p['angle'])
    omega = p['rpm']*PI/30

    def vertical(t):
        # Intersect the rod circle with the vertical guide by a scalar root.
        x, y = r*math.sin(t), r*math.cos(t)
        return brentq(lambda z: math.hypot(x,z-y)-length, y, y+length)

    def displacement(t):
        return length+r-vertical(t)

    def tilt(t):
        return math.atan2(r*math.sin(t), vertical(t)-r*math.cos(t))

    h, v, acc = derivative(displacement,a,omega)
    _, w, alpha = derivative(tilt,a,omega)
    return dict(position=h, velocity=v/1000, acceleration=acc/1000, angular=w,
                angularAcc=alpha, sliderY=vertical(a))


def bars(p):
    a, rate = math.radians(p['angle']), p['rpm']*PI/30

    def angles(t):
        # Cosine rule triangle, no Cartesian two-circle or Jacobian solver.
        x, y = p['base']-p['radius']*math.cos(t), -p['radius']*math.sin(t)
        d, l, k = math.hypot(x,y), p['rod'], p['rocker']
        direction = math.atan2(y,x)
        beta = direction + p['side']*math.acos((d*d+l*l-k*k)/(2*d*l))
        eta = direction + p['side']*(PI-math.acos((d*d+k*k-l*l)/(2*d*k)))
        return np.array([beta,eta])
    _, w, alpha = derivative(angles, a, rate)
    return dict(rodW=w[0], rockerW=w[1], rodA=alpha[0], rockerA=alpha[1])


def cam(p):
    """Integrate a prescribed sinusoidal acceleration twice."""
    speed = p['rpm']*PI/30
    t = math.radians(p['angle'])
    rise, dwell, fall = map(math.radians,[p['rise'],p['dwell'],p['fall']])
    def a(th):
        if th<rise:
            return p['lift'] * 2*PI * math.sin(2*PI*th/rise)/rise**2
        if rise+dwell<th<rise+dwell+fall:
            return -p['lift'] * 2*PI * math.sin(2*PI*(th-rise-dwell)/fall)/fall**2
        return 0.
    pts=[rise, rise+dwell, rise+dwell+fall]
    return dict(lift=quad(lambda th:(t-th)*a(th),0,t,points=pts)[0],
                velocity=quad(a,0,t,points=pts)[0]*speed/1000, acceleration=a(t)*speed**2/1000)


def cycle(p):
    # Build a pressure law in dimensional litres. Integrate the enclosed area.
    k, a, b, c = p['gamma'],p['pressureRatio'],p['cutoff'],p['compression']
    swept = PI/4*p['bore']**2*2*p['radius']*1e-6
    v0 = swept/(c-1)
    def compress(v):
        return p['inlet']*(c*v0/v)**k
    def expand(v):
        return a*compress(v0)*min(1., (b*v0/v)**k)
    work = quad(lambda v: expand(v)-compress(v),v0,c*v0,points=[b*v0])[0]
    efficiency = 1-(a*b**k-1)/(c**(k-1)*((a-1)+k*a*(b-1)))
    return dict(work=work, imep=work/swept, efficiency=efficiency, thermalResidual=0.)


def water(p):
    """Two simultaneous pipe-flow residuals, independent friction roots."""
    rho, D, B = p['rho'],p['diameter']*.001,p['branchDiameter']*.001
    mu = 2.414e-5 * 10**(247.8/(p['temp']+133.15))
    vapor = 100000*10**(4.6543-1435.264/(p['temp']+208.302))
    parallel = p['branch']=='parallel'
    def loss(q,d,l,k):
        v = q*1e-3/(PI*d*d/4)
        re = rho*v*d/mu
        def residual(f):
            return 1/math.sqrt(f)+2*math.log10(p['roughness']*.001/(3.7*d)+2.51/(re*math.sqrt(f)))
        f = brentq(residual,.001,.2,xtol=1e-14)
        return (f*l/d+k)*v*v/(2*G)

    ratio = p['rpm']/1450
    def hd(q):
        return 32*(ratio**2-.32*(q/12)**2)
    def system(u):
        qa,qb=u
        q=qa+qb if parallel else qa
        common=loss(q,D,p['suction'],.5+.38*p['bends']+.2+3*(1/p['valve']-1)**2)
        one=loss(qa,D,p['length'],1.6 if parallel else .3)
        two=loss(qb,B,p['branchLength'],1.6)
        free=hd(q)-p['height']-common
        return [free-one,free-two] if parallel else [free-one-two,qa-qb]
    result = least_squares(system, [8.,4.], bounds=([.8,.7],[70.,70.]),gtol=1e-13,ftol=1e-13,xtol=1e-13)
    assert np.linalg.norm(result.fun)<1e-9, result
    qa, qb = result.x
    q = qa+qb if parallel else qa
    eta=.78*(1-(q/(12*ratio)-1)**2)
    npsh=(p['inlet']*1000-vapor)/(rho*G)-p['lift']-loss(q,D,p['suction'],.5)
    return dict(flow=q, a=qa,b=qb,head=hd(q),eta=eta,npsh=npsh,
                power=rho*G*q*.001*hd(q)/eta,continuity=0.,energyResidual=0.,splitResidual=0.)


def prop(p):
    d, v, w = p['diameter'],p['speed'],p['rpm']*PI/30
    j=2*PI*v/(d*w)
    # Independent evaluation of the assumed curves and dimensional identities.
    thrust=p['rho']*d**2*((d*w/(2*PI))**2-.76*d*w*v/(2*PI)-.17*v*v)*p['kt']
    moment=p['rho']*d**3*((d*w/(2*PI))**2-.48*d*w*v/(2*PI)-.15*v*v)*p['kq']
    vapor = 100000*10**(4.6543-1435.264/(p['temp']+208.302))
    head = (101325-vapor)/(p['rho']*G)+p['depth']
    sigma = head/(.5/G*(v*v+(.35*d*w)**2))
    return dict(advance=j,torque=moment,thrust=thrust,power=moment*w,eta=thrust*v/(moment*w),sigma=sigma)


SOLVERS={f.__name__:f for f in [film,shaft,taper,slider,bars,cam,cycle,water,prop]}


def tolerance(name, key, p, ref):
    # Coarse exploratory grid results are reported separately and retained.
    if name=='film' and key in ('capacity','pMax','fx','fy'):
        if p['sectors']<1024:
            return None
        return (1e-4 if key=='pMax' else 1e-6)*max(abs(ref),1)
    if name=='taper':
        return None if p['intervals']<64 else abs(ref)*.0005
    if name=='slider':
        return {'acceleration':.0005,'angularAcc':.002,'velocity':1e-7,'angular':1e-6}.get(key,1e-8)
    if name=='bars':
        return 1e-6
    if name=='shaft':
        return {'momentResidual':.2,'balance':.0001}.get(key,2e-6*max(1,abs(ref)))
    return 1e-8 * max(1.,abs(ref))


def run(raw):
    groups=defaultdict(list)
    checks, failures = [], []
    start=time.perf_counter()
    for name, rows in raw['reports'].items():
        for i,row in enumerate(rows):
            p=row['p']
            reference=SOLVERS[name](p)
            for key,ref in reference.items():
                observed=row['got'][key]
                tol=tolerance(name,key,p,ref)
                diff=abs(observed-ref)
                record=dict(model=name,index=i,key=key,reference=float(ref),observed=observed,
                            absolute=float(diff),tolerance=tol,
                            status='exploration' if tol is None else 'pass' if diff<=tol else 'FAIL')
                checks.append(record)
                if record['status']=='FAIL':
                    failures.append(record)
                if tol is not None:
                    groups[name+'.'+key].append(diff)
    stats={name:dict(n=len(v),max=float(max(v)),rmse=float(np.sqrt(np.mean(np.square(v))))) for name,v in groups.items()}
    return dict(samples={k:len(v) for k,v in raw['reports'].items()},seconds=time.perf_counter()-start,
                node=raw['engine'],python=platform.python_version(),platform=platform.platform(),
                numpy=np.__version__,scipy=scipy.__version__,metrics=stats,failed=len(failures),failures=failures,
                checked=sum(len(v) for v in groups.values()),exploratory=sum(r['status']=='exploration' for r in checks),
                checks=checks)


def observe():
    return json.loads(subprocess.check_output(['node',str(ROOT/'scripts/t_marine_observe.mjs')],cwd=ROOT))


def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('--observations',type=Path)
    ap.add_argument('--out',type=Path)
    args=ap.parse_args()
    raw=json.loads(args.observations.read_text()) if args.observations else observe()
    result=run(raw)
    if args.out:
        args.out.mkdir(exist_ok=True,parents=True)
        for name,body in [('marine-observations',raw),('marine-checks',result)]:
            (args.out/(name+'.json')).write_text(json.dumps(body,indent=2,allow_nan=False)+'\n')
    print(json.dumps({k:result[k] for k in ['samples','seconds','checked','exploratory','failed']},indent=2))
    for item in result['failures'][:8]:
        print(item)
    return int(result['failed']>0)


if __name__=='__main__':
    sys.exit(main())
