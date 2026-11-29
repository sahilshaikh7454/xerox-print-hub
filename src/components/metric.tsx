'use client'
import {useEffect,useState} from 'react'
import {useReducedMotion} from 'motion/react'
import {money} from '@/lib/print'
export function Metric({label,value,currency=false,accent=''}:{label:string;value:number;currency?:boolean;accent?:string}){
 const [amount,setAmount]=useState(value),reduce=useReducedMotion()
 useEffect(()=>{
  if(reduce||!value)return
  const start=performance.now();let frame=0
  const tick=(time:number)=>{const progress=Math.min(1,(time-start)/370);setAmount(Math.round(value*(1-Math.pow(1-progress,3))));if(progress<1)frame=requestAnimationFrame(tick)}
  frame=requestAnimationFrame(tick)
  return()=>cancelAnimationFrame(frame)
 },[value,reduce])
 const display=reduce?value:amount
 return <article className={'card metric '+accent}><p>{label}</p><strong className="mono">{currency?money(display):display.toLocaleString('en-IN')}</strong></article>
}
