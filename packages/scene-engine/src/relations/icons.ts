import type { Diagram, ExpandedPart } from '@memory-palace/shared';
/** General visual vocabulary for network, organizational and process diagrams. */
export function diagramIcon(shape:NonNullable<Diagram['nodes'][number]['shape']>,color='#61b9dc'):ExpandedPart[] {
  const parts:ExpandedPart[]=[];
  const add=(id:string,shape:ExpandedPart['shape'],x:number,y:number,z:number,w:number,h:number,d:number,c=color,material:ExpandedPart['material']='glossy')=>parts.push({id,shape,position:{x,y,z},size:{x:w,y:h,z:d},color:c,material});
  switch(shape){
    case 'monitor':add('screen','box',0,0.55,0,0.85,0.55,0.12,'#26374d');add('display','box',0,0.55,0.07,0.72,0.42,0.03,color,'glow');add('stand','cylinder',0,0.16,0,0.09,0.3,0.09);add('foot','box',0,0.04,0,0.5,0.08,0.3);break;
    case 'server':add('rack','box',0,0.5,0,0.65,1,0.5,'#293b50');for(let i=0;i<4;i++){add(`bay-${i}`,'box',0,0.18+i*0.21,0.26,0.55,0.16,0.03);add(`led-${i}`,'sphere',0.19,0.18+i*0.21,0.29,0.05,0.05,0.05,'#a8ff9b','glow');}break;
    case 'router':case 'switch':add('body','box',0,0.22,0,0.9,0.3,0.5);for(let i=0;i<6;i++)add(`port-${i}`,'box',-0.34+i*0.135,0.23,0.26,0.08,0.07,0.025,'#b7ffbf','glow');if(shape==='router')for(const x of [-0.32,0.32])add(`antenna-${x<0?'l':'r'}`,'cylinder',x,0.52,-0.15,0.035,0.4,0.035,'#293b50');break;
    case 'cloud':for(let i=0;i<3;i++)add(`lobe-${i}`,'sphere',(i-1)*0.25,0.38+(i===1?0.15:0),0,0.55,0.55,0.55);break;
    case 'person':add('head','sphere',0,0.78,0,0.28,0.28,0.28);add('body','capsule',0,0.35,0,0.4,0.55,0.3);break;
    case 'database':case 'cylinder':add('body','cylinder',0,0.4,0,0.7,0.8,0.7);if(shape==='database')for(let i=0;i<3;i++)add(`band-${i}`,'cylinder',0,0.16+i*0.25,0,0.73,0.035,0.73,'#dcf4ff');break;
    case 'sphere':add('body','sphere',0,0.4,0,0.8,0.8,0.8);break;
    default:add('body','box',0,0.4,0,0.8,0.8,0.65);
  }
  return parts;
}
