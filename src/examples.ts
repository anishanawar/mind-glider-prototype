import type { Control, Glider } from './glider.ts'

// Bundled (written by Claude Code during development, not generated at runtime), so the workflow can be tried without an API key.
const s = (id: string, label: string, min: number, max: number, step: number, initial: number, why: string): Control =>
  ({ id, label, kind: 'slider', why, min, max, step, options: [], initial: String(initial) })
const o = (id: string, label: string, options: string[], why: string): Control =>
  ({ id, label, kind: 'choice', why, min: 0, max: 1, step: 1, options, initial: options[0] })

export const examples: { prompt: string; glider: Glider }[] = [
  {
    prompt: 'A poster for a small jazz night',
    glider: {
      title: 'Jazz night poster',
      question: 'How much order does a poster about improvisation need?',
      controls: [
        s('density', 'Density', 3, 40, 1, 16, 'Energy against breathing room.'),
        s('order', 'Order', 0, 1, 0.02, 0.5, 'A clear rhythm against surprise.'),
        s('scale', 'Shape size', 0.3, 2, 0.05, 1, 'A few bold gestures against texture.'),
        s('type', 'Title size', 0.5, 1.2, 0.05, 0.9, 'Being read against being felt.'),
        o('shape', 'Shape', ['arc', 'bar', 'disc'], 'Each suggests a different instrument.'),
        { id: 'ink', label: 'Ink', kind: 'color', why: 'Late-night warmth against cool restraint.', min: 0, max: 1, step: 1, options: [], initial: '#24407a' },
      ],
      blindSpots: ['Only one typeface and one line of copy.', 'Ignores print cost and viewing distance.', 'Legibility is estimated only from how much ink sits behind the title.'],
      code: `return{update(p){const W=600,H=800;let out='',cover=0;const cols=Math.ceil(Math.sqrt(p.density));
for(let i=0;i<p.density;i++){const gx=(i%cols+.5)/cols*W,gy=(Math.floor(i/cols)+.5)/Math.ceil(p.density/cols)*H;const rx=Math.random()*W,ry=Math.random()*H,rot=Math.random()*360*(1-p.order),z=Math.random();const x=gx*p.order+rx*(1-p.order),y=gy*p.order+ry*(1-p.order),r=(50+40*z*(1-p.order))*p.scale,op=.25+.6*z;
if(y+r>590&&y-r<720)cover++;
const tr='transform="translate('+x+' '+y+') rotate('+rot+')" opacity="'+op+'"';
out+=p.shape==='disc'?'<circle '+tr+' r="'+r+'" fill="'+p.ink+'"/>':p.shape==='bar'?'<rect '+tr+' x="'+-r*.15+'" y="'+-r+'" width="'+r*.3+'" height="'+2*r+'" fill="'+p.ink+'"/>':'<path '+tr+' d="M'+-r+' 0A'+r+' '+r+' 0 0 1 '+r+' 0" fill="none" stroke="'+p.ink+'" stroke-width="'+r*.28+'"/>'}
root.innerHTML='<svg viewBox="0 0 600 800" style="width:100%;height:100%;background:#e9e6df"><defs><clipPath id="c"><rect width="600" height="800"/></clipPath></defs><g clip-path="url(#c)"><rect width="600" height="800" fill="#faf8f2"/>'+out+'<text x="40" y="'+690+'" font-size="'+84*p.type+'" font-weight="800" fill="#15171c" font-family="Georgia,serif">Blue hour</text><text x="42" y="745" font-size="26" fill="#15171c">Thursday, 9 pm, downstairs</text></g></svg>';
return{'Shapes behind title':cover,'Shapes':p.density}}}`,
    },
  },
  {
    prompt: 'How a crowd of simple creatures ends up moving together',
    glider: {
      title: 'Flock',
      question: 'Where does a crowd become a group?',
      controls: [
        s('cohesion', 'Pull together', 0, 2, 0.05, 0.8, 'Belonging against crowding.'),
        s('align', 'Match direction', 0, 2, 0.05, 0.8, 'Coordination against independence.'),
        s('space', 'Personal space', 0, 3, 0.05, 1, 'Safety against closeness.'),
        s('sight', 'Sight', 15, 140, 5, 60, 'Local knowledge against global awareness.'),
        s('noise', 'Whim', 0, 2, 0.05, 0.3, 'Adaptability against stability.'),
        s('count', 'Creatures', 10, 160, 5, 80, 'A handful and a crowd can obey the same rules differently.'),
      ],
      blindSpots: ['Every creature is identical.', 'No obstacles, food or predators.', 'The world wraps at its edges.'],
      code: `const c=document.createElement('canvas');c.style.cssText='width:100%;height:100%;display:block';root.append(c);const g=c.getContext('2d');let P,b=[],W=1,H=1;
return{update(p){P=p;W=c.width=root.clientWidth||1;H=c.height=root.clientHeight||1;while(b.length<p.count){const a=Math.random()*6.283;b.push({x:Math.random()*W,y:Math.random()*H,u:Math.cos(a)*60,v:Math.sin(a)*60})}b.length=p.count;return{'Each can see':p.sight+' px','Creatures per 100×100 px':(p.count/(W*H)*10000).toFixed(1)}},
frame(t,dt){g.fillStyle='#f4f7fa';g.fillRect(0,0,W,H);g.fillStyle='#24407a';
for(const a of b){let n=0,cx=0,cy=0,u=0,v=0,sx=0,sy=0;for(const o of b){if(o===a)continue;const dx=o.x-a.x,dy=o.y-a.y,d=dx*dx+dy*dy;if(d<P.sight*P.sight){n++;cx+=dx;cy+=dy;u+=o.u;v+=o.v;if(d<400){const q=1/(d+10);sx-=dx*q;sy-=dy*q}}}
if(n){a.u+=(cx/n*P.cohesion*1.5+(u/n-a.u)*P.align*2+sx*P.space*350)*dt;a.v+=(cy/n*P.cohesion*1.5+(v/n-a.v)*P.align*2+sy*P.space*350)*dt}
a.u+=(Math.random()-.5)*P.noise*900*dt;a.v+=(Math.random()-.5)*P.noise*900*dt;const m=Math.hypot(a.u,a.v)||1,k=Math.max(40,Math.min(120,m))/m;a.u*=k;a.v*=k;a.x=(a.x+a.u*dt+W)%W;a.y=(a.y+a.v*dt+H)%H;
const r=Math.atan2(a.v,a.u);g.beginPath();g.moveTo(a.x+Math.cos(r)*7,a.y+Math.sin(r)*7);g.lineTo(a.x+Math.cos(r+2.5)*5,a.y+Math.sin(r+2.5)*5);g.lineTo(a.x+Math.cos(r-2.5)*5,a.y+Math.sin(r-2.5)*5);g.fill()}}}`,
    },
  },
  {
    prompt: 'What my week should look like while finishing a thesis',
    glider: {
      title: 'Thesis week',
      question: 'What are you willing to trade for an earlier finish?',
      controls: [
        s('hours', 'Writing hours a day', 1, 9, 0.5, 4, 'Speed against stamina.'),
        s('days', 'Writing days a week', 2, 7, 1, 5, 'Momentum against recovery.'),
        s('block', 'Block length (hours)', 0.5, 4, 0.5, 1.5, 'Depth against flexibility.'),
        s('sleep', 'Sleep (hours)', 5, 9, 0.5, 7.5, 'Time awake against useful time.'),
        s('left', 'Focused hours left to do', 50, 500, 10, 200, 'Ambition against a finish date.'),
        o('when', 'Best time', ['morning', 'afternoon', 'evening'], 'When you work decides what it displaces.'),
      ],
      blindSpots: ['The focus and fatigue formulas are invented assumptions.', 'Treats every day as the same.', 'Leaves out other people and deadlines.'],
      code: `return{update(p){const f=Math.max(.2,1-Math.max(0,p.hours-4)*.08-Math.max(0,7.5-p.sleep)*.12)*(p.block<1?.75:p.block>3?.88:1)*(p.days===7?.88:1);const eff=p.hours*p.days*f,weeks=p.left/eff,free=7*(24-p.sleep)-p.hours*p.days-28;
const S={morning:8,afternoon:13,evening:17}[p.when],wake=8-Math.max(0,p.sleep-8)-.5;let z='';
for(let d=0;d<7;d++){const x=70+d*74;z+='<text x="'+(x+31)+'" y="24" text-anchor="middle" font-size="15" fill="#33415c">'+'MTWTFSS'[d]+'</text><rect x="'+x+'" y="36" width="62" height="384" rx="3" fill="#eef2f7"/>';
const asleep=(a,b)=>{z+='<rect x="'+x+'" y="'+(36+a*16)+'" width="62" height="'+(b-a)*16+'" fill="#c9d3e2"/>'};asleep(Math.max(0,wake-p.sleep),wake);if(p.sleep>wake)asleep(24-(p.sleep-wake),24);
if(d<p.days){let left=p.hours,h=S;while(left>0&&h<24){const q=Math.min(left,p.block,24-h);z+='<rect x="'+x+'" y="'+(36+h*16)+'" width="62" height="'+(q*16-2)+'" rx="2" fill="#24407a" opacity="'+(.35+.65*f)+'"/>';left-=q;h+=q+.5}}}
for(const h of[0,6,12,18,24])z+='<text x="58" y="'+(41+h*16)+'" text-anchor="end" font-size="13" fill="#56657f">'+h+':00</text>';
root.innerHTML='<svg viewBox="0 0 600 440" style="width:100%;height:100%;background:#fff">'+z+'</svg>';return{'Weeks to finish':weeks.toFixed(1),'Useful hours a week':eff.toFixed(1),'Focus (assumed)':Math.round(f*100)+'%','Unclaimed hours a week':Math.round(free)}}}`,
    },
  },
]
