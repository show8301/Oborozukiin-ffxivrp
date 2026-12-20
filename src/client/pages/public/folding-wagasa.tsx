import { useId } from 'react';
import type { CSSProperties } from 'react';

// Reuse one textured image across clipped sectors. Each paper leaf pleats
// tangentially before its radial span contracts, rather than scaling a flat disc.
export function FoldingWagasa() {
  const id='wagasa-'+useId().replace(/[^a-z\d_-]/gi,'');
  const leaves=Array.from({length:24},(_,index)=>{
    const angle=index*15;
    const point=(degrees:number)=>{
      const radians=degrees*Math.PI/180;
      return `${(384+560*Math.cos(radians)).toFixed(2)} ${(384+560*Math.sin(radians)).toFixed(2)}`;
    };
    return {angle,path:`M384 384 L${point(angle-7.65)} A560 560 0 0 1 ${point(angle+7.65)} Z`};
  });
  return <svg className="folding-wagasa" viewBox="0 0 768 768" aria-hidden="true" focusable="false">
    <defs>
      <image id={id+'-paper'} href="/design/loading-wagasa.webp" width="768" height="768" />
      {leaves.map((leaf,index)=><clipPath key={index} id={`${id}-leaf-${index}`}><path d={leaf.path}/></clipPath>)}
    </defs>
    <g className="wagasa-gather"><circle cx="384" cy="384" r="330" fill="#612a39"/></g>
    {leaves.map((leaf,index)=><g key={index} transform={`rotate(${leaf.angle} 384 384)`}>
      <g className="wagasa-fold-leaf" style={{'--fold-turn':index%2?'2deg':'-2deg'} as CSSProperties}>
        <g transform={`rotate(${-leaf.angle} 384 384)`}>
          <use href={'#'+id+'-paper'} clipPath={`url(#${id}-leaf-${index})`}/>
        </g>
        <path className="wagasa-fold-rib" d="M390 384 L714 384" fill="none" stroke="#c3a181" strokeWidth="2.5"/>
      </g>
    </g>)}
    <circle className="wagasa-fold-tip" cx="384" cy="384" r="5.5" fill="#c1a17c" stroke="#4c2530" strokeWidth="3"/>
  </svg>;
}
