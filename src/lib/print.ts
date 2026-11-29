import type {PrintOptions} from './schemas'
export const money = (paise: number) => new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR', maximumFractionDigits:2, minimumFractionDigits:paise%100?2:0}).format(paise/100)
export function pageIndices(range: string, count: number): number[] {
  if (!Number.isInteger(count) || count < 1 || count > 10000) throw new Error('This document has an unsupported page count.')
  if (!range || range.toLowerCase() === 'all') return Array.from({length:count},(_,index)=>index)
  const selected = new Set<number>()
  for (const part of range.split(',')) {
    const match = /^\s*(\d+)\s*(?:-\s*(\d+)\s*)?$/.exec(part)
    if (!match) throw new Error('Enter a page range such as 1–3, 5 using a hyphen.')
    const start = Number(match[1]), end = Number(match[2] ?? match[1])
    if (start < 1 || end < start || end > count) throw new Error('The page range is outside this document.')
    for (let i=start; i<=end; i++) selected.add(i-1)
  }
  return [...selected]
}
export type Price = {paper:string;color:string;sides:string;paise:number}
export function quote(count: number, options: PrintOptions, prices: Price[]) {
  const pages = Math.ceil(pageIndices(options.range, count).length / options.perSheet) * options.copies
  const rate = prices.find(item=>item.paper===options.paper && item.color===options.color && item.sides===options.sides)
  if (!rate) throw new Error('This shop has not set a price for that print combination.')
  return {pages, amount:pages*rate.paise, colorPages:options.color==='color'?pages:0}
}
export const defaultPrices = ['A4','A3','Legal','Letter'].flatMap(paper=>['bw','color'].flatMap(color=>['single','double'].map(sides=>({paper,color,sides,paise:(color==='bw'?200:1000)*(paper==='A3'?2:1)}))))
export const orderDay = (time = new Date()) => new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(time)
export const label = (s: string) => s.replaceAll('_',' ').toLowerCase().replace(/^./, letter=>letter.toUpperCase())
