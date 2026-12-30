// Six reproducible cases per chapter: three input sets, then three inverse problems.
// Numerical answers use the displayed inputs, never the current state of a slider.
export const variants=6;
const task=(route,unit,value,prompt,first,next,method,error)=>({
  route,unit,value,prompt,first,next,error,kind:'calculation',
  solution:method.map((s,lang)=>s+' ≈ '+value.toPrecision(3)+
    (unit==='1'?'':'\u00a0'+(unit==='cycles'?['次','cycles'][lang]:unit)))
});
const makers={
  1(i,inverse){
    const [h,n]=[['110',2],['111',3],['200',4]][i],a=[.30,.36,.50][i],d=[.21,.22,.25][i];
    return task('crystal','nm',inverse?d*Math.sqrt(n):a/Math.sqrt(n),
      inverse?['立方晶体的 ('+h+') 面间距为 '+d+' nm，反求晶格常数。','Cubic ('+h+') planes are '+d+' nm apart. Find the lattice constant.']:
        ['立方晶胞边长 '+a+' nm。求 ('+h+') 面间距。','A cubic cell has edge '+a+' nm. Find the spacing of ('+h+') planes.'],
      ['分别平方三个指数。','Square the three indices separately.'],
      ['平方和为 '+n+'。面间距乘它的平方根等于边长。','The sum is '+n+'. The spacing times its square root gives the edge.'],
      Array(2).fill(inverse?'a = '+d+' × √'+n:'d = '+a+' / √'+n),
      ['指数不是截距，(200) 与 (100) 的间距不同。','Indices are not intercepts. (200) and (100) spacings differ.']);
  },
  2(i,inverse){
    const dc=[-50,25,-80][i],J=-1e-10*dc/.001;
    const datum='D = 10⁻¹⁰ m²/s, Δx = 1 mm, ';
    return task('atlas-2/model-flux',inverse?'mol/m³':'mol/(m²·s)',inverse?-J*.001/1e-10:J,
      inverse?[datum+'J = '+J.toExponential(1)+' mol/(m²·s)。线性稳态下右端比左端的浓度高多少？保留符号。',
        datum+'J = '+J.toExponential(1)+' mol/(m²·s). For a steady linear profile find right minus left concentration. Keep the sign.']:
        [datum+'Δc = '+dc+' mol/m³。线性稳态下，向右为正，求通量。','For a steady linear profile with '+datum+'Δc = '+dc+' mol/m³, find the rightward flux.'],
      ['向右的浓度梯度与通量符号相反。','Rightward flux has the opposite sign to the gradient.'],
      ['先用 0.001 m 代替 1 mm，再用 JΔx = −DΔc。','Use 0.001 m in JΔx = −DΔc.'],
      Array(2).fill(inverse?'Δc = −('+J.toExponential(1)+') × 0.001 / 10⁻¹⁰':'J = −10⁻¹⁰ × ('+dc+') / 0.001'),
      ['负值表示方向，不得先取绝对值。','A minus sign carries direction. Do not take absolute values.']);
  },
  4(i,inverse){
    const g=[40,100,160][i],r=400/g;
    return task('atlas-4/model-nucleus',inverse?'MJ/m³':'nm',inverse?400/r:400/g,
      inverse?['球形均匀晶核 γ = 0.2 J/m²，临界半径 '+r+' nm。反求体积自由能差的绝对值。','A spherical homogeneous nucleus with γ = 0.2 J/m² has critical radius '+r+' nm. Find the magnitude of the bulk driving energy per volume.']:
        ['均匀形核，球面能 γ = 0.2 J/m²，体积驱动力 '+g+' MJ/m³，求临界半径。','For homogeneous nucleation with spherical surface energy γ = 0.2 J/m² and bulk driving magnitude '+g+' MJ/m³, find the critical radius.'],
      ['令总自由能增量对半径的导数为零。','Set the derivative of the free-energy change with respect to radius to zero.'],
      ['非零根满足 r* · |Δgᵥ| = 2γ。1 MJ 等于 10⁶ J。','The nonzero root obeys r* · |Δgᵥ| = 2γ. One MJ equals 10⁶ J.'],
      Array(2).fill(inverse?'|Δgᵥ| = 0.4 / ('+r+' × 10⁻⁹) / 10⁶':'r* = 0.4 × 10⁹ / ('+g+' × 10⁶)'),
      ['这里求势垒顶点，令总增量为零会得到另一个半径。','The barrier peaks here. Setting the energy change itself to zero gives another radius.']);
  },
  5(i,inverse){
    const t=[5,10,20][i],x=[.2,.5,.8][i];
    return task('atlas-5/model-jmak',inverse?'s':'%',inverse?Math.sqrt(-Math.log1p(-x)/.01):-100*Math.expm1(-.01*t*t),
      inverse?['等温示例 X = 1 − exp(−0.01 t²)，t 用秒。何时达到 '+x*100+'%？','For isothermal X = 1 − exp(−0.01 t²), with t in seconds, when is '+x*100+'% reached?']:
        ['等温示例 X = 1 − exp(−0.01 t²)，t 用秒。'+t+' s 时转变了百分之几？','For isothermal X = 1 − exp(−0.01 t²), with t in seconds, what percentage has transformed at '+t+' s?'],
      ['先写未转变的分数。','Write the untransformed fraction first.'],
      ['ln(1 − X) = −0.01 t²，且时间非负。','ln(1 − X) = −0.01 t² with nonnegative time.'],
      Array(2).fill(inverse?'t = √[−ln(1 − '+x+') / 0.01]':'100X = 100[1 − exp(−0.01 × '+t+'²)]'),
      ['对数只接收分数。该示例假设最终能全部转变。','Use fractions in logarithms. Complete eventual transformation is assumed here.']);
  },
  6(i,inverse){
    const t=[800,1800,5000][i],l=[20,60,120][i];
    return task('atlas-6/model-diffusion',inverse?'s':'µm',inverse?l*l/2:Math.sqrt(2*t),
      inverse?['一维自由扩散，D = 10⁻¹² m²/s。位移均方根达到 '+l+' µm 需多久？','For free 1D diffusion at D = 10⁻¹² m²/s, how long for an RMS displacement of '+l+' µm?']:
        ['一维自由扩散，D = 10⁻¹² m²/s。'+t+' s 后位移的均方根是多少？','For free 1D diffusion at D = 10⁻¹² m²/s, find the RMS displacement after '+t+' s.'],
      ['先将 D 换成 µm²/s。','Convert D to µm²/s.'],
      ['D = 1 µm²/s，位移均方为 2Dt。','D = 1 µm²/s and the mean square displacement equals 2Dt.'],
      Array(2).fill(inverse?'t = '+l+'² / (2 × 1)':'ℓ = √(2 × 1 × '+t+')'),
      ['均方根不是按最低硬度验收的渗层深度。','RMS displacement is distinct from a case depth defined by minimum hardness.']);
  },
  7(i,inverse){
    const F=[750,1750,3750][i],s=[25,100,180][i];
    return task('atlas-7/model-stress',inverse?'N':'MPa',inverse?s*20:F/20,
      inverse?['原截面 20 mm² 的试样在何种拉力下达到工程应力 '+s+' MPa？','What tensile force gives '+s+' MPa engineering stress on an original area of 20 mm²?']:
        ['试样原截面 20 mm²，加载 '+F+' N 后截面减为 19 mm²。求工程拉应力。','A tensile specimen shrinks from 20 to 19 mm² at '+F+' N. Find engineering stress.'],
      ['先选取与工程应力相配的面积。','Choose the area that defines engineering stress.'],
      ['1 MPa = 1 N/mm²，故 F = σA₀。','1 MPa = 1 N/mm², so F = σA₀.'],
      Array(2).fill(inverse?'F = '+s+' × 20':'σ = '+F+' / 20'),
      ['瞬时截面积用于真应力。','Instantaneous area belongs in true stress.']);
  },
  8(i,inverse){
    const v=[.2,.4,.55][i],E=[20.5,37,50.2][i];
    return task('atlas-8/model-mixture',inverse?'%':'GPa',inverse?(E-4)*100/66:4+66*v,
      inverse?['连续纤维与基体等应变，模量各为 70、4 GPa。要达到 '+E+' GPa，纤维体积百分数应是多少？','Continuous fibres and matrix share strain. Their moduli are 70 and 4 GPa respectively. What fibre volume percentage gives '+E+' GPa?']:
        ['连续纤维占体积的 '+Math.round(v*100)+'%，模量 70 GPa，基体 4 GPa。无孔、等应变下求纵向模量。','Continuous 70 GPa fibres fill '+Math.round(v*100)+'% by volume in a 4 GPa matrix. Find the pore-free equal-strain axial modulus.'],
      ['基体填满剩余体积。','Matrix fills the remaining volume.'],
      ['用小数表示 V，合并为 E = 4 + 66V。','With V a fraction, collect terms to get E = 4 + 66V.'],
      Array(2).fill(inverse?'100V = 100 × ('+E+' − 4) / 66':'E = 4 + 66 × '+v),
      ['质量比不能直接代替体积比，横向加载也未必等应变。','Mass fractions do not substitute for volume fractions. Transverse loading need not preserve equal strain.']);
  },
  9(i,inverse){
    const h=[6,8,9.5][i],L=[125,140,160][i];
    return task('atlas-9/model-rolling','mm',inverse?1000/L:1000/h,
      inverse?['轧前长 100 mm、厚 10 mm，轧后长 '+L+' mm。忽略宽展与损耗，求出口厚度。','An initial length of 100 mm at 10 mm thickness rolls to '+L+' mm. With no spread or loss, find exit thickness.']:
        ['轧前长 100 mm、厚 10 mm，轧后厚 '+h+' mm。忽略宽展与损耗，求出口长度。','Roll a strip 100 mm long and 10 mm thick to '+h+' mm thickness. With no spread or loss, find exit length.'],
      ['假设密度不变并列出体积守恒。','Assume fixed density and write volume conservation.'],
      ['宽度消去，L₀h₀ = L₁h₁。','Cancel width to obtain L₀h₀ = L₁h₁.'],
      Array(2).fill(inverse?'h₁ = 100 × 10 / '+L:'L₁ = 100 × 10 / '+h),
      ['长度增幅与厚度减幅的分母不同，百分数不能直接相加。','Length gain and thickness reduction refer to different bases. Their percentages do not cancel.']);
  },
  10(i,inverse){
    const n=[400,900,1600][i],v=[45,90,150][i];
    return task('atlas-10/model-cut',inverse?'r/min':'m/min',inverse?v*1000/(30*Math.PI):30*Math.PI*n/1000,
      inverse?['车削直径 30 mm，目标线速度 '+v+' m/min。连续可调时理论转速为多少？','Turn a 30 mm diameter at '+v+' m/min. What is the theoretical continuously adjustable speed?']:
        ['车削直径 30 mm，主轴 '+n+' r/min。求外圆线速度。','Turn a 30 mm diameter at '+n+' r/min. Find surface speed.'],
      ['先求转一圈所走的路程。','Find distance travelled in one revolution.'],
      ['周长为 0.030π m，乘每分钟转数。','Multiply the circumference 0.030π m by revolutions per minute.'],
      Array(2).fill(inverse?'n = '+v+' / (0.030π)':'v = 0.030π × '+n),
      ['这里给的是直径，另乘 2 会使速比出错。','The given size is a diameter. Another factor of two changes the ratio incorrectly.']);
  },
  11(i,inverse){
    const u=[4,6,9][i],c=[4,5,10][i];
    return task('atlas-11/model-uncertainty','µm',inverse?Math.sqrt(c*c-9):Math.hypot(3,u),
      inverse?['长度和的合成标准不确定度上限为 '+c+' µm。两项独立，一项标准不确定度为 3 µm，另一项最大允许多少？','The combined standard uncertainty of a sum of lengths must stay within '+c+' µm. Independent inputs include one at 3 µm standard uncertainty. Find the maximum for the other.']:
        ['两个独立长度读数的标准不确定度为 3 和 '+u+' µm。求其差值的合成标准不确定度。','Independent length readings have standard uncertainties 3 and '+u+' µm. Find the combined standard uncertainty of their difference.'],
      ['先求方差，长度相减时灵敏系数为 +1 和 −1。','Work in variances. Sensitivity coefficients are +1 and −1 for subtraction.'],
      ['独立项的方差相加，最终取非负平方根。','Add independent variance contributions and take the nonnegative root.'],
      Array(2).fill(inverse?'u₂,max = √('+c+'² − 3²)':'u_c = √(3² + '+u+'²)'),
      ['共同零偏会产生相关性；覆盖因子也不属于此式。','A shared zero offset may introduce correlation. A coverage factor is outside this formula.']);
  },
  12(i,inverse){
    const n=[15000,40000,80000][i],d=[.45,.75,1][i];
    const limits=['两档恒幅寿命各为 10⁵ 和 2 × 10⁴ 次，第二档用去 5000 次。','Constant-amplitude lives are 10⁵ and 2 × 10⁴ cycles. The second block uses 5000 cycles. '];
    return task('atlas-12/model-miner',inverse?'cycles':'1',inverse?(d-.25)*1e5:n/1e5+.25,
      inverse?[limits[0]+'若线性损伤指标合计 '+d+'，第一档用去多少次？',limits[1]+'For total linear damage '+d+', how many first-block cycles were used?']:
        [limits[0]+'第一档用去 '+n+' 次，求线性损伤总和（无量纲）。',limits[1]+'With '+n+' first-block cycles, find total dimensionless linear damage.'],
      ['每档都用自身的恒幅寿命归一化。','Normalize each block by its own constant-amplitude life.'],
      ['第二档占 5000/20000 = 0.25。','The second block contributes 5000/20000 = 0.25.'],
      Array(2).fill(inverse?'n₁ = ('+d+' − 0.25) × 10⁵':'D = '+n+' / 10⁵ + 0.25'),
      ['指标可超过 1，不能据此给出精确失效时间。','The index can exceed one. It cannot timestamp a failure.']);
  },
  3(i,inverse){
    const m=[200,125,80][i],c=[.45,.16,.65][i],carbon=+(m*c/100).toPrecision(8);
    const route='atlas-3/model-balance';
    return inverse?task(route,'wt% C',100*carbon/m,
      ['一批 '+m+' g 合金含 '+carbon+' g 碳。求含碳量。','A '+m+' g alloy contains '+carbon+' g carbon. Find its carbon content.'],
      ['找出分母代表的总量。','Identify the total for the denominator.'],
      ['先求质量分数，再乘 100。','Find the mass fraction and then multiply by 100.'],
      ['C₀ = 100 × '+carbon+' / '+m,'C₀ = 100 × '+carbon+' / '+m],
      ['分母是整批质量，含溶质。','The batch mass includes the solute.']):
      task(route,'g',carbon,
      ['封闭熔体重 '+m+' g，含 '+c+' wt% C。求其中碳的质量。','A closed '+m+' g melt contains '+c+' wt% C. Find the carbon mass.'],
      ['重量百分数换成分数。','Convert mass percent to a fraction.'],
      ['每 100 g 熔体中有 '+c+' g 碳。','Each 100 g of melt contains '+c+' g of carbon.'],
      ['m_C = '+m+' × '+c+' / 100','m_C = '+m+' × '+c+' / 100'],
      ['直接乘百分数读数会放大一百倍。','Using the percent number directly gives a hundredfold error.']);
  }
};

export function generate(chapter,variant=0){
  if(!Number.isInteger(variant)||variant<0||variant>=variants||!/^atlas-([1-9]|1[0-2])$/.test(chapter))
    throw new RangeError('Unknown chapter or exercise');
  const row=makers[Number(chapter.slice(6))](variant%3,variant>=3);
  return {...row,id:chapter+'/calculation-'+(variant+1)};
}

// Grade to half a unit of the third significant digit. Reject trailing text,
// hexadecimal, blank and non-finite inputs. Keep the student's unrounded draft.
export function grade(question,raw){
  const s=String(raw).trim();
  if(!s||s.length>64||!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?$/i.test(s))return 'invalid';
  const candidate=Number(s),correct=question.value;
  if(!Number.isFinite(candidate))return 'invalid';
  const half=correct===0?0:5*10**(Math.floor(Math.log10(Math.abs(correct)))-3);
  return Math.abs(candidate-correct)<=half+4*Number.EPSILON*Math.abs(correct)?'match':'retry';
}
