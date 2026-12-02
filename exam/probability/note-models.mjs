const sqrt2pi = Math.sqrt(2 * Math.PI);
const clamp01 = x => Math.max(0, Math.min(1, x));
const discrete = (min, max, mass) => ({
  discrete: true, support: [min, max], density: mass
});
const continuous = (min, max, density, cdf) => ({
  discrete: false, support: [min, max], density, cdf
});
function logChoose(n, k) {
  if (!Number.isInteger(k) || k < 0 || k > n) return -Infinity;
  let log = 0;
  for (let j = 1; j <= Math.min(k, n - k); j++) log += Math.log((n - j + 1) / j);
  return log;
}

// Lanczos approximation for positive arguments used by the density and CDF.
const lanczos = [
  676.5203681218851, -1259.1392167224028, 771.3234287776531,
  -176.6150291621406, 12.507343278686905, -0.13857109526572012,
  9.984369578019572e-6, 1.5056327351493116e-7
];
function logGamma(z) {
  if (z < .5) return Math.log(Math.PI) - Math.log(Math.sin(Math.PI * z)) - logGamma(1 - z);
  z -= 1;
  let sum = 0.9999999999998099;
  for (let i = 0; i < lanczos.length; i++) sum += lanczos[i] / (z + i + 1);
  const t = z + 7.5;
  return Math.log(sqrt2pi) + (z + .5) * Math.log(t) - t + Math.log(sum);
}
function nonzero(x) { return Math.abs(x) < 1e-30 ? 1e-30 : x; }
function gammaP(a, x) {
  if (x <= 0) return 0;
  if (x === Infinity) return 1;
  const scale = Math.exp(a * Math.log(x) - x - logGamma(a));
  if (x < a + 1) {
    let term = 1 / a;
    let sum = term;
    for (let i = 1; i <= 300; i++) {
      term *= x / (a + i);
      sum += term;
      if (Math.abs(term) <= Math.abs(sum) * 1e-13) break;
    }
    return clamp01(scale * sum);
  }
  let b = x + 1 - a;
  let c = 1e30;
  let d = 1 / b;
  let fraction = d;
  for (let i = 1; i <= 300; i++) {
    const an = i * (a - i);
    b += 2;
    d = 1 / nonzero(an * d + b);
    c = nonzero(b + an / c);
    const update = c * d;
    fraction *= update;
    if (Math.abs(update - 1) < 1e-13) break;
  }
  return clamp01(1 - scale * fraction);
}
function betaFraction(a, b, x) {
  let c = 1;
  let d = 1 / nonzero(1 - (a+b)*x/(a+1));
  let fraction = d;
  for (let m=1; m<=300; m++) {
    let n = m*(b-m)*x/((a+2*m-1)*(a+2*m));
    d = 1/nonzero(1+n*d);
    c = nonzero(1+n/c);
    fraction *= d*c;
    n = -(a+m)*(a+b+m)*x/((a+2*m)*(a+2*m+1));
    d = 1/nonzero(1+n*d);
    c = nonzero(1+n/c);
    const update = d*c;
    fraction *= update;
    if (Math.abs(update-1)<1e-13) break;
  }
  return fraction;
}
function betaI(a,b,x) {
  if(x<=0)return 0;
  if(x>=1)return 1;
  if(x>(a+1)/(a+b+2))return 1-betaI(b,a,1-x);
  const scale=Math.exp(logGamma(a+b)-logGamma(a)-logGamma(b)+a*Math.log(x)+b*Math.log1p(-x));
  return clamp01(scale*betaFraction(a,b,x)/a);
}
function normalCdf(z) {
  const area=gammaP(.5,z*z/2);
  return (1+(z<0?-area:area))/2;
}
function recurrenceCdf(supportMin, mass) {
  return x=>{
    let sum=0;
    for(let k=supportMin;k<=Math.floor(x);k++)sum+=mass(k);
    return clamp01(sum);
  };
}
function gamma(shape,scale) {
  return continuous(0,Infinity,
    x=>x>0?Math.exp((shape-1)*Math.log(x/scale)-x/scale-logGamma(shape))/scale:0,
    x=>gammaP(shape,x/scale));
}
const distributions = {
  bernoulli({p}) {
    return {...discrete(0,1,k=>k===0?1-p:k===1?p:0),cdf:x=>x<0?0:x<1?1-p:1};
  },
  binomial({n,p}) {
    const mass=k=>{
      if(p===0)return Number(k===0);
      if(p===1)return Number(k===n);
      return Math.exp(logChoose(n,k)+k*Math.log(p)+(n-k)*Math.log1p(-p));
    };
    return {...discrete(0,n,mass),cdf:x=>x>=n?1:recurrenceCdf(0,mass)(x)};
  },
  geometric({p}) {
    const mass=k=>!Number.isInteger(k)||k<1?0:p*(1-p)**(k-1);
    return {...discrete(1,Infinity,mass),cdf:x=>x<1?0:1-(1-p)**Math.floor(x)};
  },
  poisson({lambda}) {
    const mass=k=>!Number.isInteger(k)||k<0?0:Math.exp(k*Math.log(lambda)-lambda-logGamma(k+1));
    return {...discrete(0,Infinity,mass),cdf:x=>x===Infinity?1:recurrenceCdf(0,mass)(x)};
  },
  hypergeometric({N,K,n}) {
    const low=Math.max(0,n-(N-K)), high=Math.min(n,K);
    const mass=k=>Math.exp(logChoose(K,k)+logChoose(N-K,n-k)-logChoose(N,n));
    return {...discrete(low,high,mass),cdf:x=>x>=high?1:recurrenceCdf(low,mass)(x)};
  },
  uniform({a,b}) {
    return continuous(a,b,x=>x>=a&&x<=b?1/(b-a):0,x=>clamp01((x-a)/(b-a)));
  },
  exponential({theta}) {
    return continuous(0,Infinity,x=>x>=0?Math.exp(-x/theta)/theta:0,x=>x>=0?-Math.expm1(-x/theta):0);
  },
  gamma({shape,scale}) { return gamma(shape,scale); },
  normal({mu,sigma}) {
    return continuous(-Infinity,Infinity,
      x=>Math.exp(-.5*((x-mu)/sigma)**2)/(sigma*sqrt2pi),
      x=>normalCdf((x-mu)/sigma));
  },
  chiSquare({df}) { return gamma(df/2,2); },
  studentT({df}) {
    const c=Math.exp(logGamma((df+1)/2)-logGamma(df/2))/Math.sqrt(df*Math.PI);
    return continuous(-Infinity,Infinity,
      x=>c*(1+x*x/df)**(-(df+1)/2),
      x=>{
        const half=betaI(df/2,.5,df/(df+x*x))/2;
        return x<0?half:1-half;
      });
  },
  fisherF({df1,df2}) {
    const a=df1/2,b=df2/2;
    const norm=logGamma(a+b)-logGamma(a)-logGamma(b);
    return continuous(0,Infinity,
      x=>x>0?Math.exp(norm+a*Math.log(df1/df2)+(a-1)*Math.log(x)-(a+b)*Math.log1p(df1*x/df2)):0,
      x=>x===Infinity?1:x<=0?0:betaI(a,b,df1*x/(df1*x+df2)));
  }
};
function intervalProbability(model, from, to) {
  if(to<from)return 0;
  return clamp01(model.cdf(to)-model.cdf(model.discrete?Math.ceil(from)-1:from));
}
function quantile(model,p,[low,high]) {
  if(model.cdf(low)>p||model.cdf(high)<p)throw RangeError('Quantile outside bracket');
  for(let i=0;i<65;i++){
    const mid=(low+high)/2;
    if(model.cdf(mid)<p)low=mid;
    else high=mid;
  }
  return high;
}
function sumTwoUniforms(width=1) {
  return continuous(0,2*width,
    x=>x<0||x>2*width?0:Math.min(x,2*width-x)/width**2,
    x=>x<=0?0:x>=2*width?1:x<=width?(x/width)**2/2:1-((2*width-x)/width)**2/2);
}
function squareUniform(width=1) {
  return continuous(0,width*width,
    x=>x>0&&x<=width*width?1/(2*width*Math.sqrt(x)):0,
    x=>x<=0?0:Math.min(1,Math.sqrt(x)/width));
}
function normalRandom(random=Math.random) {
  return Math.sqrt(-2*Math.log(1-random()))*Math.cos(2*Math.PI*random());
}
function correlatedNormals(rho,random=Math.random) {
  const x=normalRandom(random);
  return [x,rho*x+Math.sqrt(1-rho*rho)*normalRandom(random)];
}
function triangularJointConditional(x) {
  return distributions.uniform({a:0,b:x});
}



const param = (name, label, min, max, step, value) => ({name,label,min,max,step,value});
const success = (value=.3) => param('p','单次成功概率 p',.01,.99,.01,value);
const df = (value=8) => param('df','自由度',1,40,1,value);
const pStats = '《统计学 v2》';
const pTheory = '《概率论 v2》';
const presets = {
  bernoulli: {
    title:'0–1 分布', source:pTheory+' 第 99 页', topics:'1.6 独立试验 · 2.2 分布律',
    example:'用 1 表示一次检验发现次品，0 表示没有发现。拖动 p，观察两个可能取值的概率如何重新分配。',
    params:[success()], make:distributions.bernoulli, domain:()=>[0,1], event:[1,1]
  },
  binomial: {
    title:'二项分布', source:pTheory+' 第 99–102 页', topics:'2.2 独立重复计数 · 新习题 1.20、2.3、5.2',
    example:'固定抽检 n 件产品，且各件是否为次品独立同分布。X 是次品总数。',
    params:[param('n','试验次数 n',1,50,1,10),success(.2)],
    make:distributions.binomial, domain:({n})=>[0,n], event:[2,10]
  },
  geometric: {
    title:'几何分布', source:pTheory+' 第 107 页', topics:'2.2 等待首次成功',
    example:'每次中奖率为 p，独立购买，X 是直到第一次中奖所用的次数。把两个端点都设为 3，查看第三次才中奖的概率。',
    params:[success()], make:distributions.geometric,
    domain:({p})=>[1,Math.min(100,Math.ceil(Math.log(.005)/Math.log1p(-p)))], event:[1,3]
  },
  poisson: {
    title:'泊松分布', source:pTheory+' 第 103–106 页', topics:'2.2 稀有事件与泊松近似 · 新习题 2.3',
    example:'X 是固定时段里出现的故障数，λ 是该时段的平均故障数。增加 λ，看概率质量如何从 0 附近向右移动。',
    params:[param('lambda','平均次数 λ',.1,20,.1,3)], make:distributions.poisson,
    domain:({lambda})=>[0,Math.ceil(lambda+5*Math.sqrt(lambda)+3)], event:[0,2]
  },
  hypergeometric: {
    title:'超几何分布', source:'《修改版本－新习题》第 4 页 1.10', topics:'1.4 不放回抽取 · 2.2 分布律',
    example:'10 件产品中有 2 件次品。不放回抽 n 件，X 表示抽到的次品件数。',
    params:[param('n','抽样件数 n',1,10,1,2)],
    make:({n})=>distributions.hypergeometric({N:10,K:2,n}), domain:()=>[0,2], event:[2,2]
  },
  uniform: {
    title:'均匀分布', source:pTheory+' 第 122 页', topics:'2.4 密度与区间概率 · 新习题 2.10',
    example:'设一个到达时刻均匀落在 [a,b] 中。区间概率等于重叠部分长度除以总长度。',
    params:[param('a','左端点 a',-5,0,.5,0),param('b','右端点 b',.5,10,.5,6)],
    make:distributions.uniform, domain:({a,b})=>[a-1,b+1], event:[1,4]
  },
  exponential: {
    title:'指数分布', source:pTheory+' 第 124–125 页', topics:'2.4 等待时间与无记忆性 · 新习题 2.11、4.8',
    example:'用 θ 表示平均等待时长，率参数 λ=1/θ。改变 θ，观察等候较久的概率如何变化。',
    params:[param('theta','尺度 θ',.2,5,.1,1)], make:distributions.exponential,
    domain:({theta})=>[0,6*theta], event:[0,2]
  },
  gamma: {
    title:'伽玛分布', source:pTheory+' 第 126–127 页', topics:'2.4 密度 · 3.5 等待时间相加',
    example:'当形状参数为整数时，可表示若干独立同尺度指数等待时间的总和。把形状调到 1，可以与指数分布对照。',
    params:[param('shape','形状 α',.5,10,.5,2),param('scale','尺度 β',.5,4,.1,1)],
    make:distributions.gamma, domain:({shape,scale})=>[0,scale*(shape+6*Math.sqrt(shape))], event:[0,4]
  },
  normal: {
    title:'正态分布', source:pTheory+' 第 128–137 页', topics:'2.4 密度 · 6.2 正态抽样 · 新习题 6.1',
    example:'μ 移动钟形曲线的中心，σ 控制曲线的宽窄。曲线阴影表示区间概率。',
    params:[param('mu','均值 μ',-3,3,.1,0),param('sigma','标准差 σ',.3,3,.1,1)],
    make:distributions.normal, domain:({mu,sigma})=>[mu-5*sigma,mu+5*sigma], event:[-1,1]
  },
  square: {
    title:'随机变量变换 · 平方', source:pTheory+' 第 138 页起', topics:'2.5 分布函数法 · 新习题 2.16–2.18',
    example:'X 在 [−a,a] 上均匀，Y=X²。Y≤y 对应 X 落在 [−√y,√y]，需要同时考虑两个分支。',
    params:[param('a','半宽 a',.5,4,.1,1)],
    make:({a})=>squareUniform(a), domain:({a})=>[0,a*a], event:[0,.25]
  },
  convolution: {
    title:'独立变量求和 · 卷积', source:pTheory+' 第 190–192 页', topics:'3.5 和的分布 · 新习题 3.11',
    example:'两段独立的等待时间各在 [0,a] 上均匀。看总等待时间的密度为何在 a 处最高。',
    params:[param('a','单段最长等待 a',.5,4,.1,1)],
    make:({a})=>sumTwoUniforms(a), domain:({a})=>[0,2*a], event:[0,.5]
  },
  conditional: {
    title:'联合支持域 · 条件分布', source:pTheory+' 第 174、177 页起', topics:'3.2 边缘 · 3.3 条件',
    example:'(X,Y) 均匀落在三角形 0<Y<X<1。固定 X=x 后，Y 只能落在 (0,x)，截线越短，条件密度越高。',
    params:[param('x','截线位置 x',.05,.95,.05,.6)],
    make:({x})=>triangularJointConditional(x), domain:()=>[0,1], event:[0,.3]
  },
  chiSquare: {
    title:'卡方分布', source:pStats+' 第 8–11、17 页', topics:'6.2 抽样分布 · 7.4 方差区间 · 新习题 7.12、8.5',
    example:'独立标准正态变量的平方和。若先用同一份样本估计总体均值，正态样本离差平方和的自由度为 n−1。',
    params:[df()], make:distributions.chiSquare,
    domain:({df})=>[0,df+6*Math.sqrt(2*df)], event:[0,15.507]
  },
  studentT: {
    title:'Student t 分布', source:pStats+' 第 12–13、17 页', topics:'6.2 抽样分布 · 新习题 6.6、7.10',
    example:'正态总体方差未知，用样本标准差估计标准误。把自由度从 3 往上调，观察 t 曲线与标准正态曲线的差别。',
    params:[df(5)], make:distributions.studentT, domain:()=>[-6,6], event:[-1.96,1.96],
    compare:()=>distributions.normal({mu:0,sigma:1}), compareLabel:'标准正态'
  },
  fisherF: {
    title:'F 分布', source:pStats+' 第 14–16、19 页', topics:'6.2 方差比 · 新习题 8.8',
    example:'两个独立卡方变量分别除以各自自由度后作比。交换自由度时，对应的是原随机量的倒数分布。',
    params:[param('df1','分子自由度',1,40,1,5),param('df2','分母自由度',1,50,1,10)],
    make:distributions.fisherF, domain:()=>[0,8], event:[0,3]
  }
};




function node(tag,text,attrs={}) {
  const el=document.createElement(tag);
  if(text!==null)el.textContent=text;
  for(const [name,value] of Object.entries(attrs))el.setAttribute(name,value);
  return el;
}
function slider(name,min,max,step,value) {
  const label=node('label',null);
  const input=node('input',null,{type:'range',min,max,step,value});
  const output=node('output',input.value);
  input.addEventListener('input',()=>output.value=input.value);
  label.append(node('span',name),input,output);
  return {label,input,output};
}
function layout(root,title,example,source) {
  const controls=node('div',null,{class:'pm-controls'});
  const canvas=node('canvas',null,{width:656,height:260,role:'img','aria-label':title+'示意图'});
  const description=node('p','',{class:'pm-readout','aria-live':'polite'});
  root.classList.add('probability-model');
  root.replaceChildren(node('h4',title),node('p',example),controls,canvas,description,node('p',source,{class:'pm-source'}));
  return {controls,canvas,description};
}
function scale(canvas,[lo,hi],top,max) {
  const ctx=canvas.getContext('2d');
  const {width,height}=canvas;
  const left=52,right=width-20,bottom=height-38;
  const X=x=>left+(right-left)*(x-lo)/(hi-lo);
  const Y=y=>bottom-(bottom-top)*y/max;
  ctx.clearRect(0,0,width,height);
  ctx.font='14px system-ui,sans-serif';
  ctx.strokeStyle='#82978e';
  ctx.lineWidth=1;
  ctx.beginPath();ctx.moveTo(left,top);ctx.lineTo(left,bottom);ctx.lineTo(right,bottom);ctx.stroke();
  function xtick(value) {
    ctx.fillStyle='#526b62';
    ctx.textAlign='center';
    ctx.fillText(Number(value.toFixed(2)),X(value),bottom+22);
  }
  return {ctx,left,right,bottom,X,Y,xtick};
}
function drawDistribution(canvas,model,domain,from,to,compare) {
  const [lo,hi]=domain;
  const discrete=model.discrete;
  const count=discrete?hi-lo+1:240;
  const xs=Array.from({length:count},(_,i)=>discrete?lo+i:lo+(hi-lo)*(i+.5)/count);
  const chartDomain=discrete?[lo-.55,hi+.55]:domain;
  const peak=Math.max(.001,...xs.map(model.density),...(compare?xs.map(compare.density):[]));
  const g=scale(canvas,chartDomain,18,peak*1.08);
  const {ctx,X,Y,bottom}=g;
  if(discrete){
    const bar=Math.min(52,(X(lo+1)-X(lo))*.7);
    for(const x of xs){
      const y=Y(model.density(x));
      ctx.fillStyle=x>=from&&x<=to?'#18785d':'#a8bad0';
      ctx.fillRect(X(x)-bar/2,y,bar,bottom-y);
    }
    const step=Math.max(1,Math.ceil(count/10));
    xs.filter((_,i)=>i%step===0).forEach(g.xtick);
    return;
  }
  const a=Math.max(lo,from);
  const b=Math.min(hi,to);
  if(b>a){
    ctx.fillStyle='#a5dec6';
    ctx.beginPath();ctx.moveTo(X(a),bottom);
    for(let i=0;i<=120;i++){
      const x=a+(b-a)*i/120;
      ctx.lineTo(X(x),Math.max(18,Y(model.density(x))));
    }
    ctx.lineTo(X(b),bottom);ctx.closePath();ctx.fill();
  }
  for(const current of [model,compare].filter(Boolean)){
    ctx.strokeStyle=current===model?'#18785d':'#9b5a33';
    ctx.lineWidth=2.5;
    ctx.setLineDash(current===model?[]:[7,5]);
    ctx.beginPath();
    xs.forEach((x,i)=>ctx[i?'lineTo':'moveTo'](X(x),Math.max(18,Y(current.density(x)))));
    ctx.stroke();
  }
  ctx.setLineDash([]);
  for(let i=0;i<=5;i++)g.xtick(lo+(hi-lo)*i/5);
}

function mountProbabilityModel(root,key) {
  const preset=presets[key];
  if(!preset)throw RangeError('Unknown probability model '+key);
  const view=layout(root,preset.title,preset.example,preset.source+' · '+preset.topics);
  const inputs=preset.params.map(p=>{
    const field=slider(p.label,p.min,p.max,p.step,p.value);
    view.controls.append(field.label);
    return [p.name,field.input];
  });
  const endpoints=['区间左端点','区间右端点'].map(label=>slider(label,0,1,.01,0));
  view.controls.append(...endpoints.map(field=>field.label));
  function update(resetDefaults=false, changedIndex=-1){
    const values=Object.fromEntries(inputs.map(([name,input])=>[name,Number(input.value)]));
    const model=preset.make(values);
    const domain=preset.domain(values);
    let [from,to]=endpoints.map(field=>Number(field.input.value));
    if(resetDefaults)[from,to]=preset.event;
    from=Math.max(domain[0],Math.min(domain[1],from));
    to=Math.max(domain[0],Math.min(domain[1],to));
    if(from>to){
      if(changedIndex===1)from=to;
      else to=from;
    }
    endpoints.forEach(({input,output},i)=>{
      input.min=domain[0];input.max=domain[1];input.step=model.discrete?1:'any';
      input.value=String(i?to:from);
      output.value=Number(input.value).toFixed(model.discrete?0:2);
    });
    drawDistribution(view.canvas,model,domain,from,to,preset.compare?.(values));
    const probability=intervalProbability(model,from,to)*100;
    const d=model.discrete?0:2;
    const axes=model.discrete?'柱高为单点概率。':'曲线下阴影面积为区间概率。';
    const comparison=preset.compareLabel?' 虚线为'+preset.compareLabel+'。':'';
    view.description.textContent='区间 ['+from.toFixed(d)+', '+to.toFixed(d)+'] 的概率为 '+probability.toFixed(2)+'%。'+axes+comparison;
  }
  for(const [,input] of inputs)input.addEventListener('input',()=>update());
  endpoints.forEach((field,i)=>field.input.addEventListener('input',()=>update(false,i)));
  update(true);
}
function action(controls,text,handler) {
  const b=node('button',text,{type:'button'});
  b.addEventListener('click',handler);
  controls.append(b);
}
function randomTrial(p){return Number(Math.random()<p);}

function mountFrequencyTrial(root) {
  const view=layout(root,'频率与理论概率','选择正面概率，再重复抛掷。绿色线显示累计正面频率，橙色虚线表示设定的理论值。','《概率论 v2》第 18、276 页起 · 第 1、5 章');
  const chance=slider('理论正面概率 p',.05,.95,.05,.5);
  view.controls.append(chance.label);
  let outcomes=[],hits=0;
  function draw(){
    const g=scale(view.canvas,[0,Math.max(1,outcomes.length)],18,1);
    const {ctx,X,Y,right,left}=g;
    const p=Number(chance.input.value);
    ctx.strokeStyle='#a05a38';ctx.lineWidth=2;ctx.setLineDash([6,5]);
    ctx.beginPath();ctx.moveTo(left,Y(p));ctx.lineTo(right,Y(p));ctx.stroke();ctx.setLineDash([]);
    ctx.strokeStyle='#18785d';ctx.beginPath();
    outcomes.forEach((frequency,i)=>ctx[i?'lineTo':'moveTo'](X(i+1),Y(frequency)));ctx.stroke();
    [0,Math.floor(outcomes.length/2),outcomes.length].filter((x,i,a)=>a.indexOf(x)===i).forEach(g.xtick);
    view.description.textContent='已抛掷 '+outcomes.length+' 次，正面 '+hits+' 次。'+(outcomes.length?'当前频率 '+(hits/outcomes.length*100).toFixed(2)+'%。':'点击按钮开始试验。');
  }
  function reset(){outcomes=[];hits=0;draw();}
  for(const count of [10,100,1000])action(view.controls,'抛 '+count+' 次',()=>{
    for(let i=0;i<count&&outcomes.length<20000;i++){
      hits+=randomTrial(Number(chance.input.value));
      outcomes.push(hits/(outcomes.length+1));
    }
    draw();
  });
  action(view.controls,'重置',reset);
  chance.input.addEventListener('input',reset);
  draw();
}

function mountCltTrial(root) {
  const view=layout(root,'样本均值与中心极限定理','每轮独立掷 n 次骰子，把一轮的平均点数换算成 Z=(X̄−3.5)/(√(35/12)/√n)。橙线为标准正态密度。','《概率论 v2》第 283 页起 · 5.2 中心极限定理');
  const size=slider('每轮掷骰次数 n',1,80,1,12);
  view.controls.append(size.label);
  function draw(){
    const n=Number(size.input.value);
    const runs=2400, lo=-4,hi=4,bins=32,step=(hi-lo)/bins;
    const histogram=Array(bins).fill(0);
    const standardError=Math.sqrt(35/(12*n));
    let included=0;
    for(let run=0;run<runs;run++){
      let sum=0;
      for(let i=0;i<n;i++)sum+=1+Math.floor(Math.random()*6);
      const z=(sum/n-3.5)/standardError;
      const bucket=Math.floor((z-lo)/step);
      if(bucket>=0&&bucket<bins){histogram[bucket]++;included++;}
    }
    const heights=histogram.map(x=>x/(runs*step));
    const g=scale(view.canvas,[lo,hi],18,Math.max(.45,...heights)*1.07);
    const {ctx,X,Y,bottom}=g;
    ctx.fillStyle='#79bba4';
    heights.forEach((h,i)=>ctx.fillRect(X(lo+i*step)+1,Y(h),X(lo+step)-X(lo)-2,bottom-Y(h)));
    const normal=distributions.normal({mu:0,sigma:1});
    ctx.strokeStyle='#a05a38';ctx.lineWidth=2.5;ctx.beginPath();
    for(let i=0;i<=160;i++){
      const x=lo+(hi-lo)*i/160;
      ctx[i?'lineTo':'moveTo'](X(x),Y(normal.density(x)));
    }
    ctx.stroke();[lo,-2,0,2,hi].forEach(g.xtick);
    view.description.textContent='已模拟 '+runs+' 轮，每轮 '+n+' 次。样本均值的理论标准误约为 '+standardError.toFixed(3)+'。显示 '+included+' 轮的标准化结果。';
  }
  size.input.addEventListener('input',draw);
  action(view.controls,'重新抽样',draw);
  draw();
}

function mountJointNormal(root) {
  const view=layout(root,'二维正态 · 相关系数','两个边缘都为标准正态。改变 ρ，看点云如何随相关方向和强度变化。','《概率论 v2》第 176、188、245–250 页 · 第 3、4 章');
  const correlation=slider('相关系数 ρ',-.95,.95,.05,.65);
  view.controls.append(correlation.label);
  let latent=[];
  function sample(){latent=Array.from({length:390},()=>correlatedNormals(0));draw();}
  function draw(){
    const rho=Number(correlation.input.value);
    const g=scale(view.canvas,[-4,4],18,8);
    const {ctx,X,Y}=g;
    ctx.fillStyle='#18785d88';
    for(const [x,z] of latent){
      const y=rho*x+Math.sqrt(1-rho*rho)*z;
      if(Math.abs(x)>4||Math.abs(y)>4)continue;
      ctx.beginPath();ctx.arc(X(x),Y(y+4),3,0,2*Math.PI);ctx.fill();
    }
    [-4,-2,0,2,4].forEach(g.xtick);
    ctx.fillStyle='#526b62';ctx.textAlign='right';
    for(const y of [-4,-2,0,2,4])ctx.fillText(y,g.left-8,Y(y+4)+4);
    view.description.textContent='设定相关系数 ρ='+rho.toFixed(2)+'。给定 X=x 时，Y 的条件均值为 ρx，条件方差约为 '+(1-rho*rho).toFixed(3)+'。';
  }
  correlation.input.addEventListener('input',draw);
  action(view.controls,'重抽点云',sample);
  sample();
}

function mountConfidenceTrial(root) {
  const view=layout(root,'置信区间的重复抽样','每轮从 N(0,1) 抽样，按已知总体标准差构造双侧均值区间。绿色区间覆盖真均值 0，橙色区间未覆盖。','《统计学 v2》置信区间 · 新习题 7.10');
  const size=slider('每轮样本量',3,80,1,16);
  const level=slider('置信水平（%）',80,99,1,95);
  view.controls.append(size.label,level.label);
  const normal=distributions.normal({mu:0,sigma:1});
  function draw(){
    const n=Number(size.input.value), p=Number(level.input.value)/100;
    const half=quantile(normal,(1+p)/2,[-9,9])/Math.sqrt(n);
    const count=30;
    const g=scale(view.canvas,[-3,3],18,count);
    const {ctx,X,Y}=g;
    ctx.strokeStyle='#526b62';ctx.beginPath();ctx.moveTo(X(0),Y(0));ctx.lineTo(X(0),Y(count));ctx.stroke();
    let covered=0;
    for(let row=0;row<count;row++){
      let mean=0;
      for(let i=0;i<n;i++)mean+=normalRandom()/n;
      const includes=Math.abs(mean)<=half;
      covered+=Number(includes);
      ctx.strokeStyle=includes?'#18785d':'#a05a38';
      ctx.lineWidth=3;ctx.beginPath();
      ctx.moveTo(X(mean-half),Y(row+.5));ctx.lineTo(X(mean+half),Y(row+.5));ctx.stroke();
    }
    [-3,-2,-1,0,1,2,3].forEach(g.xtick);
    view.description.textContent=covered+' / '+count+' 个区间覆盖真均值。区间半宽 '+half.toFixed(3)+'。';
  }
  size.input.addEventListener('input',draw);
  level.input.addEventListener('input',draw);
  action(view.controls,'重新抽取 30 组',draw);
  draw();
}

function mountTestTrial(root) {
  const view=layout(root,'拒绝域与 p 值','假定 H₀ 下 Z 服从标准正态。切换备择方向，并移动观测 z，比较显著性水平、拒绝域和 p 值。','《统计学 v2》第 65–78 页 · 第 8 章');
  const alpha=slider('显著性水平 α',.01,.2,.01,.05);
  const z=slider('观测统计量 z',-4,4,.05,1.8);
  const tail=node('select',null,{'aria-label':'备择方向'});
  for(const [value,text] of [['both','双侧'],['left','左侧'],['right','右侧']])tail.append(node('option',text,{value}));
  view.controls.append(alpha.label,z.label,tail);
  const normal=distributions.normal({mu:0,sigma:1});
  function draw(){
    const level=Number(alpha.input.value);
    const point=Number(z.input.value);
    const side=tail.value;
    const limit=quantile(normal,1-(side==='both'?level/2:level),[-9,9]);
    const low=side==='right'?-Infinity:-limit;
    const high=side==='left'?Infinity:limit;
    const g=scale(view.canvas,[-4,4],18,.42);
    const {ctx,X,Y,bottom}=g;
    function shade(a,b){
      ctx.beginPath();ctx.moveTo(X(a),bottom);
      for(let i=0;i<=100;i++){
        const x=a+(b-a)*i/100;
        ctx.lineTo(X(x),Y(normal.density(x)));
      }
      ctx.lineTo(X(b),bottom);ctx.fill();
    }
    ctx.fillStyle='#f6be93';
    if(Number.isFinite(low))shade(-4,low);
    if(Number.isFinite(high))shade(high,4);
    ctx.strokeStyle='#18785d';ctx.lineWidth=2.5;ctx.beginPath();
    for(let i=0;i<=160;i++){
      const x=-4+i/20;
      ctx[i?'lineTo':'moveTo'](X(x),Y(normal.density(x)));
    }
    ctx.stroke();
    ctx.strokeStyle='#243faa';ctx.beginPath();ctx.moveTo(X(point),Y(0));ctx.lineTo(X(point),Y(.4));ctx.stroke();
    [-4,-2,0,2,4].forEach(g.xtick);
    const p=side==='both'?2*(1-normal.cdf(Math.abs(point))):side==='left'?normal.cdf(point):1-normal.cdf(point);
    view.description.textContent='p 值约 '+p.toFixed(4)+'，'+(p<=level?'拒绝 H₀。':'不拒绝 H₀。')+'橙色为拒绝域，蓝线为观测 z。';
  }
  alpha.input.addEventListener('input',draw);
  z.input.addEventListener('input',draw);
  tail.addEventListener('change',draw);
  draw();
}

function mountBayesTrial(root) {
  const view=layout(root,'贝叶斯公式 · 按次品反推来源','两条生产线共同供货。改变甲线供货比例和两条线的次品率，比较“甲线的次品率”和“次品来自甲线的概率”。','《概率论 v2》第 39 页起 · 新习题 1.11–1.15');
  const share=slider('甲线供货比例（%）',5,95,1,60);
  const defectA=slider('甲线次品率（%）',1,25,1,2);
  const defectB=slider('乙线次品率（%）',1,25,1,8);
  view.controls.append(share.label,defectA.label,defectB.label);
  function draw(){
    const s=Number(share.input.value)/100;
    const a=Number(defectA.input.value)/100;
    const b=Number(defectB.input.value)/100;
    const jointA=s*a,jointB=(1-s)*b;
    const posterior=jointA/(jointA+jointB);
    const ctx=view.canvas.getContext('2d');
    const {width,height}=view.canvas;
    ctx.clearRect(0,0,width,height);
    ctx.font='18px system-ui,sans-serif';
    const barWidth=width-76;
    const bar=(y,left,text)=>{
      ctx.fillStyle='#18785d';ctx.fillRect(38,y,barWidth*left,36);
      ctx.fillStyle='#cf8a62';ctx.fillRect(38+barWidth*left,y,barWidth*(1-left),36);
      ctx.fillStyle='#243c34';ctx.fillText(text,38,y-12);
    };
    bar(65,s,'全部产品 · 甲线与乙线的供货比例');
    bar(164,posterior,'只看次品 · 次品来自甲线与乙线的比例');
    ctx.fillStyle='#18785d';ctx.fillText('■ 甲线',38,235);
    ctx.fillStyle='#a05a38';ctx.fillText('■ 乙线',144,235);
    view.description.textContent='P(次品)= '+(100*(jointA+jointB)).toFixed(2)+'%。已知是次品，来自甲线的概率为 '+(100*posterior).toFixed(2)+'%。';
  }
  [share,defectA,defectB].forEach(control=>control.input.addEventListener('input',draw));
  draw();
}



const experiments = {
  bayes:mountBayesTrial, frequency:mountFrequencyTrial, clt:mountCltTrial,
  jointNormal:mountJointNormal, confidence:mountConfidenceTrial, test:mountTestTrial,
  meeting:mountMeetingTrial
};
for(const panel of document.querySelectorAll('details[data-model]')){
  panel.addEventListener('toggle',()=>{
    if(!panel.open||panel.dataset.ready)return;
    const host=panel.querySelector('.model-host');
    const key=panel.dataset.model;
    if(experiments[key])experiments[key](host);
    else mountProbabilityModel(host,key);
    panel.dataset.ready='true';
  });
}

function mountMeetingTrial(host){
  host.innerHTML=`<div class="probability-model">
    <p>两人的到达时刻分别落在 0 到 60 分钟之间。阴影带内两人能见面。</p>
    <label>最多等 <input type="range" min="0" max="60" value="15"> <output>15</output> 分钟</label>
    <button type="button">模拟 200 次</button>
    <canvas width="480" height="280" role="img" aria-label="到达时间的正方形与会面区域"></canvas>
    <p class="pm-readout" aria-live="polite"></p></div>`;
  const input=host.querySelector('input'),out=host.querySelector('output');
  const ctx=host.querySelector('canvas').getContext('2d');
  const result=host.querySelector('.pm-readout');
  let dots=[];
  function render(){
    const wait=Number(input.value), w=wait/60;
    out.value=wait;
    const x=v=>125+200*v,y=v=>235-200*v;
    ctx.clearRect(0,0,480,280);
    ctx.fillStyle='#eaf0f6';ctx.fillRect(x(0),y(1),200,200);
    ctx.fillStyle='#acdcca';ctx.beginPath();
    [[0,0],[w,0],[1,1-w],[1,1],[1-w,1],[0,w]].forEach(([a,b],i)=>ctx[i?'lineTo':'moveTo'](x(a),y(b)));
    ctx.closePath();ctx.fill();
    ctx.strokeStyle='#506e63';ctx.strokeRect(x(0),y(1),200,200);
    for(const [a,b] of dots){
      ctx.fillStyle=Math.abs(a-b)<=w?'#167355':'#b75d39';
      ctx.beginPath();ctx.arc(x(a),y(b),2.4,0,Math.PI*2);ctx.fill();
    }
    ctx.font='14px system-ui';ctx.fillStyle='#243c34';
    ctx.fillText('甲到达时间（分钟）',165,263);
    ctx.fillText('乙（分钟）',45,41);ctx.fillText('60',100,41);
    ctx.fillText('0',111,252);ctx.fillText('60',315,252);
    const hits=dots.filter(([a,b])=>Math.abs(a-b)<=w).length;
    result.textContent='理论会面概率 '+(100*(1-(1-w)**2)).toFixed(2)+'%。'+(dots.length?'模拟 '+dots.length+' 次，见面 '+hits+' 次。':'');
  }
  input.addEventListener('input',render);
  host.querySelector('button').addEventListener('click',()=>{
    dots=Array.from({length:200},()=>[Math.random(),Math.random()]);
    render();
  });
  render();
}
