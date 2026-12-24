// Everform clothes over the original folds.
const cl=(a,x,b)=>Math.min(b,Math.max(a,x)),mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t),k=(c,s,a)=>[c[0]*s,c[1]*s,c[2]*s,a]
export const tint=(who,part,x,y,c)=>{
 const [r,g,b,a]=c,L=.3*r+.59*g+.11*b,sat=Math.max(r,g,b)-Math.min(r,g,b)
 if(part!=='body')return c
 if(who==='man'){
  if(x>.32&&x<.68&&y>.03&&y<.86&&b>r*1.15&&b>g){const t=cl(0,(b-85)/50,1);return k(mix([122,170,172],[236,241,239],t),cl(.55,1+(L/(36+36*t)-1)*.75,1.12),a)}
  if(y<.21&&(x<.315||x>.685)&&sat<34){return k([32,78,86],cl(.35,L/195,1.2),a)}
 }else{
  if(x>.31&&x<.69&&y<.83&&(sat<24||b>r))return L<22?c:k([126,199,192],cl(.35,.25+.75*L/150,1.15),a)
  if(y>.51&&(x<.33||x>.67))return k([31,68,77],cl(.9,1+(L/40-1)*.12,1.1),a)
 }
 return c}
