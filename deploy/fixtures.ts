import {crc32} from 'node:zlib'
import {PDFDocument,rgb} from 'pdf-lib'
import sharp from 'sharp'
export async function documents(){
 const document=await PDFDocument.create(),page=document.addPage()
 page.drawText('Print Hub smoke test', {x:38,y:page.getHeight()-52,size:18,color:rgb(.15,.2,.25)})
 page.drawRectangle({x:38,y:page.getHeight()-100,width:70,height:28,color:rgb(.1,.7,.9)})
 const pdf=Buffer.from(await document.save())
 const png=await sharp({create:{width:24,height:16,channels:3,background:'#00aeef'}}).png().toBuffer()
 return {pdf,png,docx:docx()}
}
function docx(){
 const parts={
  '[Content_Types].xml':'<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
  '_rels/.rels':'<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
  'word/document.xml':'<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Print Hub smoke test</w:t></w:r></w:p><w:sectPr/></w:body></w:document>',
 }
 const files:Buffer[]=[],directory:Buffer[]=[]
 let offset=0
 for(const [name,xml] of Object.entries(parts)){
  const path=Buffer.from(name),bytes=Buffer.from(xml),crc=crc32(bytes),head=Buffer.alloc(30),record=Buffer.alloc(46)
  head.writeUInt32LE(0x04034b50);head.writeUInt16LE(20,4);head.writeUInt32LE(crc,14);head.writeUInt32LE(bytes.length,18);head.writeUInt32LE(bytes.length,22);head.writeUInt16LE(path.length,26)
  record.writeUInt32LE(0x02014b50);record.writeUInt16LE(20,4);record.writeUInt16LE(20,6);record.writeUInt32LE(crc,16);record.writeUInt32LE(bytes.length,20);record.writeUInt32LE(bytes.length,24);record.writeUInt16LE(path.length,28);record.writeUInt32LE(offset,42)
  files.push(head,path,bytes);directory.push(record,path);offset+=head.length+path.length+bytes.length
 }
 const central=Buffer.concat(directory),tail=Buffer.alloc(22),n=Object.keys(parts).length
 tail.writeUInt32LE(0x06054b50);tail.writeUInt16LE(n,8);tail.writeUInt16LE(n,10);tail.writeUInt32LE(central.length,12);tail.writeUInt32LE(offset,16)
 return Buffer.concat([...files,central,tail])
}
