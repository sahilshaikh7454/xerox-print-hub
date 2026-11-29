import {ImageResponse} from 'next/og'
export const size={width:1200,height:630}
export const contentType='image/png'
export const alt='Xerox Print Hub. From phone to print queue.'
export default function OpenGraph(){
 return new ImageResponse(<div style={{display:'flex',width:'100%',height:'100%',padding:78,background:'#faf8f3',color:'#14110f',flexDirection:'column',justifyContent:'space-between'}}>
 <div style={{display:'flex',fontSize:34,fontWeight:700}}>Xerox Print Hub</div><div style={{display:'flex',flexDirection:'column',fontSize:100,fontWeight:800,letterSpacing:-6,lineHeight:1.02}}><span>From phone to</span><span style={{background:'#ffd500',padding:'0px 12px',alignSelf:'flex-start'}}>print queue.</span></div>
 <div style={{display:'flex',gap:12}}>{['#00aeef','#ec008c','#ffd500','#14110f'].map(color=><span key={color} style={{display:'flex',height:22,width:22,borderRadius:22,background:color}}/>)}</div></div>,size)
}
