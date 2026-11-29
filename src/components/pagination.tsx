import Link from 'next/link'
import {pager,pageSize} from '@/lib/query'
export function Pagination({url,query,total,hi=false}:{url:string;query:Record<string,string|number>&{page:number};total:number;hi?:boolean}){
 const pages=Math.max(1,Math.ceil(total/pageSize))
 if(pages===1&&query.page===1)return null
 return <nav aria-label={hi?'पेज':'Pagination'} className="row spread wrap"><span className="muted">{hi?'पेज':'Page'} {query.page} / {pages}</span><div className="row">{query.page>1&&<Link className="button soft small" href={pager(url,query,query.page-1)}>{hi?'पिछला':'Previous'}</Link>}{query.page<pages&&<Link className="button soft small" href={pager(url,query,query.page+1)}>{hi?'अगला':'Next'}</Link>}</div></nav>
}
