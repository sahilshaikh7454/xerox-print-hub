'use client'
export default function ErrorPage({reset}:{reset:()=>void}){
 const hi=typeof document!=='undefined' && document.documentElement.lang==='hi'
 return <main className="shell page"><div className="card narrow stack"><h1>{hi?'कुछ गलत हुआ':'Something went wrong'}</h1><p>{hi?'फिर से कोशिश करें।':'Try loading this page again.'}</p><button className="button primary" onClick={reset}>{hi?'फिर कोशिश करें':'Try again'}</button></div></main>
}
