"""Independent mechanics checks. Requires NumPy and SciPy, optionally scikit-fem.
node scripts/t_mech_samples.mjs /tmp/mechanics.json
python scripts/t_mech_validate.py /tmp/mechanics.json /tmp/validation.json
No production formulas are imported. Only inputs and numerical observations
from the black box enter the comparisons. Geometry is shared in the plate test.
"""
import json
import math
import platform
import sys
from pathlib import Path

import numpy as np
import scipy
from scipy.optimize import brentq
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import spsolve
try:
    import skfem as fem
    from skfem.models.elasticity import linear_elasticity
except ImportError:
    fem=None

def norm(v):
    return float(np.max(np.abs(v)))


def beam(p):
    # Integrated differential equation and unknown reactions. No Hermite basis.
    L,E,I,P,M,q=(p[k] for k in ('L','E','I','F','M','q'))
    support=p['support']
    fixed=support=='cantilever'
    spans,station={'simple':([0,1],.5),'cantilever':([0],1),
        'continuous':([0,.5,1],.25),'shaft':([.25,.75],1)}[support]
    x=np.asarray(spans)*L
    def fields(c,z):
        S=c[2:2+len(x)]
        couple=c[-1] if fixed else 0
        forces=np.r_[S,P]
        gaps=np.maximum(np.atleast_1d(z)[:,None]-np.r_[x,station*L],0)
        D=np.maximum(z-station*L,0)
        u=c[0]+c[1]*z+(q*z**4/24+(gaps**3)@forces/6-(M*D**2+couple*z**2)/2)/(E*I)
        rot=c[1]+(q*z**3/6+(gaps**2)@forces/2-M*D-couple*z)/(E*I)
        return u,rot
    def residual(c):
        S=c[2:2+len(x)]
        couple=c[-1] if fixed else 0
        b=[sum(S)+P+q*L,S@x+P*L*station+q*L**2/2+M+couple]
        return np.r_[b,fields(c,x)[0],[c[1]] if fixed else []]
    n=2+len(x)+int(fixed)
    origin=residual(np.zeros(n))
    args=np.linalg.solve(np.asarray([residual(d)-origin for d in np.eye(n)]).T,-origin)
    y,slope=fields(args,np.linspace(0,L,p['n']+1))
    return y,slope,args[2:2+len(x)],np.rint(np.array(spans)*p['n']).astype(int)


def plane(p,o):
    # Recover constant shape gradients from interpolation constraints. Use
    # independent triplet assembly and sparse LU, not browser band/CG solvers.
    nodes=np.asarray(o['nodes'])
    cells=np.asarray(o['cells'],dtype=int)
    E,nu,t=p['E'],p['nu'],p['t']
    lam=E*nu/(1+nu)/(1-2*nu)
    mu=E/2/(1+nu)
    if p['state']=='stress':lam=2*lam*mu/(lam+2*mu)
    C=np.diag([2*mu,2*mu,mu])+lam*np.outer([1,1,0],[1,1,0])
    n=len(nodes)*2
    xp=nodes[cells]
    design=np.concatenate([np.ones((len(cells),3,1)),xp],axis=2)
    grad=np.linalg.inv(design)[:,1:,:]
    area=np.linalg.det(design)/2
    assert np.min(area)>0
    B=np.zeros((len(cells),3,6))
    B[:,0,::2]=grad[:,0];B[:,1,1::2]=grad[:,1]
    B[:,2,::2]=grad[:,1];B[:,2,1::2]=grad[:,0]
    stiffness=(B.transpose(0,2,1)@C@B)*(t*area[:,None,None])
    dofs=(2*cells[:,:,None]+np.arange(2)).reshape((-1,6))
    rows=np.repeat(dofs,6,axis=1).ravel();cols=np.tile(dofs,(1,6)).ravel()
    K=coo_matrix((stiffness.ravel(),(rows,cols)),shape=(n,n)).tocsr()
    f=np.zeros(n)
    # Generate boundary quadrature weights from outer-node spacing.
    for sign in (-1,1):
        ids=np.where(np.isclose(nodes[:,0],sign*p['L']/2))[0]
        ids=ids[np.argsort(nodes[ids,1])]
        f[2*ids]=np.gradient(nodes[ids,1])*t*sign*p['traction']
        f[2*ids[[0,-1]]]*=.5
    left,right=(np.argmin(np.linalg.norm(nodes-[sign*p['L']/2,0],axis=1)) for sign in (-1,1))
    free=np.setdiff1d(np.arange(n),[2*left,2*left+1,2*right+1])
    def solve(matrix):
        u=np.zeros(n)
        u[free]=spsolve(matrix[free][:,free],f[free])
        return u
    u=solve(K)
    e=np.einsum('...ij,...j->...i',B,u[dofs])
    s=e@C.T
    zz=(s[:,0]+s[:,1])*nu if p['state']=='strain' else np.zeros(len(cells))
    mean=(s[:,0]+s[:,1])/2
    peak=max(np.max(zz),np.max(mean+np.hypot(s[:,0]-mean,s[:,2])))
    err=None
    if fem is not None:
        mesh=fem.MeshTri(nodes.T.copy(),cells.T.copy(),sort_t=False)
        basis=fem.Basis(mesh,fem.ElementVector(fem.ElementTriP1()))
        sk=fem.asm(linear_elasticity(lam,mu),basis)*t
        err=norm(solve(sk)-o['u'])
    return u,peak,.5*(f@u),err


def validate(filepath):
    data=json.loads(Path(filepath).read_text())
    rows,conv=[],{}
    for n,case in enumerate(data['rows']):
        model,p,o=case['model'],case['p'],case['o']
        def compare(name,actual,target,limit=1e-7):
            delta=norm(np.array(actual)-target)
            scale=max(1,norm(target))
            rows.append(dict(case=n,model=model,quantity=name,absolute=delta,
                             scaled=delta/scale,limit=limit,passed=bool(delta<=limit*scale)))
            return delta
        def trend(name,level,v):
            conv.setdefault(name,[]).append([level,float(v)])
        if model=='stress':
            x,y,z,xy,xz,yz=(p[k] for k in ('xx','yy','zz','xy','xz','yz'))
            S=np.array([[x,xy,xz],[xy,y,yz],[xz,yz,z]])
            a,b=np.deg2rad([p['theta'],p['phi']])
            v=np.array([np.cos(a)*np.cos(b),np.sin(a)*np.cos(b),np.sin(b)])
            e=(1+p['nu'])*S/p['E']+np.eye(3)*(p['alpha']*p['dT']-p['nu']*np.trace(S)/p['E'])
            roots=np.linalg.eigvalsh(S)
            dev=S-np.eye(3)*np.trace(S)/3
            compare('principal',o['s'],roots[::-1]);compare('strain',o['e'],e*1e6)
            compare('normal',o['normal'],v@S@v)
            compare('shear',o['shear'],np.linalg.norm(S@v-v*(v@S@v)))
            compare('vm',o['vm'],np.sqrt(1.5*np.sum(dev**2)));compare('tresca',o['tresca'],np.ptp(roots))
        elif model=='bar':
            # Solve two force unknowns from the centre joint and end condition.
            length=p['L']/2
            c=length/np.array([p['A']*p['E'],p['A2']*p['E2']])
            g=length*np.array([p['alpha']*p['dT'],p['alpha2']*p['dT2']])
            force=np.linalg.solve([[1,-1],c if p['support']=='both' else [0,1]],
                                  [p['middle'],-sum(g) if p['support']=='both' else p['F']])
            U=np.r_[0,np.cumsum(c*force+g)]
            compare('displacement',o['u'],np.interp(np.linspace(0,2*length,p['n']+1),[0,length,2*length],U))
            compare('reactions',np.array(o['R'])[[0,-1]],[-force[0],force[1]-p['F']])
            compare('stress',o['stress'],np.repeat(force/np.array([p['A'],p['A2']]),p['n']//2))
        elif model=='beam':
            u,rot,force,ids=beam(p)
            compare('displacement',o['u'],u);compare('rotation',o['theta'],rot)
            compare('supports',np.array(o['R'])[ids],force,1e-6)
        elif model=='plate':
            u,peak,U,sk=plane(p,o)
            compare('sparse LU',o['u'],u);compare('strain energy',o['energy'],U)
            compare('peak',o['peak'],peak)
            if sk is not None:compare('scikit-fem',sk,0)
            if p['shape']!='plain':trend(p['shape']+'-'+p['state'],p['n'],o['peak']/p['traction'])
        elif model=='tube':
            a,b=p['a'],p['b'];pi,po=p['pi'],p['po'];E,v=p['E'],p['nu']
            if p['fit']:
                def gap(P):
                    hub=a*(p['alpha']*p['dT']+P/E*((b*b+a*a)/(b*b-a*a)+v))
                    shaft=p['interference']/2+a*(p['coreT']*p['coreAlpha']-P*(1-p['shaftNu'])/p['shaftE'])
                    return hub-shaft
                pi=0. if gap(0)>=0 else brentq(gap,0,1e6)
                compare('contact',o['pi'],pi)
            A,B=np.linalg.solve([[1,-1/a**2],[1,-1/b**2]],[-pi,-po])
            r=np.linspace(a,b,p['n']+1)
            def stress(r):
                sr=A-B/r**2;st=A+B/r**2
                sz=np.zeros_like(r) if p['state']=='stress' else v*(sr+st)-E*p['alpha']*p['dT']
                return sr,st,sz
            sr,st,sz=stress(r)
            u=r*((st-v*(sr+sz))/E+p['alpha']*p['dT'])
            err=compare('displacement',o['u'],u,3e-4)
            if not p['fit']:
                trend('tube-'+p['state'],p['n'],err)
                ref=np.array(stress((r[:-1]+r[1:])/2)).T
                compare('stress',o['s'],ref,.04)
        elif model=='heat':
            length=p['L']*.001;area=p['A']*1e-6
            compare('heat balance',o['balance'],0,1e-6)
            if p['transient']:
                y=np.linspace(0,1,p['n']+1);j=np.arange(1,180)
                Fo=p['k']*p['duration']/(p['rho']*p['cp']*length**2)
                T=1-y-np.sin(np.pi*y[:,None]*j)@(2/(j*np.pi)*np.exp(-Fo*(np.pi*j)**2))
                exact=p['right']+T*(p['left']-p['right'])
                trend('heat-time',p['steps'],compare('temperature',o['T'],exact,.025))
            else:
                R=length/(2*area)*np.array([1/p['k'],1/p['k2']])
                if p['boundary']=='flux':q=-p['flux']*area
                else:q=(p['left']-p['right'])/(sum(R)+(1/(p['h']*area) if p['boundary']=='convection' else 0))
                compare('rate',o['rate'],q)
                compare('temperature',np.array(o['T'])[[0,p['n']//2,-1]],p['left']-np.r_[0,np.cumsum(q*R)])
        elif model=='mode':
            order=p['mode']
            if p['support']=='simple':beta=order*math.pi
            else:
                cant=p['support']=='cantilever'
                k=order-1 if cant else order
                beta=brentq(lambda x:math.cos(x)*math.cosh(x)+(1 if cant else -1),k*math.pi,(k+1)*math.pi)
            frequency=(beta/(p['L']*.001))**2*math.sqrt(p['E']*1e6*p['I']*1e-12/(p['rho']*p['A']*1e-6))/(2*math.pi)
            compare('frequency',o['freq'],frequency,.08)
            trend('mode-'+p['support']+'-'+str(order),p['n'],abs(o['freq']/frequency-1))
    for k,a in conv.items():
        if k.startswith(('mode-','tube-','heat-')):
            assert a[-1][1]<a[0][1],(k,a)
    summary={}
    for k in sorted(set(r['model'] for r in rows)):
        values=[q['scaled'] for q in rows if q['model']==k]
        summary[k]={'n':len(values),'max':max(values),'mean':float(np.mean(values)),'rms':float(np.mean(np.square(values))**.5)}
    solver={}
    for count in {r['n'] for r in data['bench']}:
        for method in ('cg','band'):
            runs=[r for r in data['bench'] if r['n']==count and r['method']==method]
            solver[str(count)+'/'+method]={k:float(np.median([r[k] for r in runs])) for k in runs[0] if k not in ('method','trial','n')}
    return dict(environment={'numpy':np.__version__,'scipy':scipy.__version__,'python':platform.python_version(),
                             'scikit-fem':fem.__version__ if fem else None},
                cases=len(data['rows']),failures=[z for z in rows if not z['passed']],comparisons=len(rows),
                summary=summary,convergence=conv,bench=solver,rows=rows)


if __name__=='__main__':
    result=validate(sys.argv[1])
    Path(sys.argv[2]).write_text(json.dumps(result,indent=2)+'\n')
    print(result['cases'],result['comparisons'],result['environment'])
    print('failed',len(result['failures']),result['failures'][:4])
    if result['failures']:sys.exit(1)
