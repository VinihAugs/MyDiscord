'use client';
import type { CSSProperties } from 'react';
export function VolumeSlider({label,value,onChange,disabled=false}:{label:string;value:number;onChange(value:number):void;disabled?:boolean}) {
  return <input className="styled-volume-slider" aria-label={label} aria-valuetext={`${value}%`} type="range" min="0" max="200" step="5" value={value} disabled={disabled} style={{'--volume-fill':`${Math.max(0,Math.min(200,value))/2}%`} as CSSProperties} onChange={event=>onChange(Number(event.target.value))}/>;
}
