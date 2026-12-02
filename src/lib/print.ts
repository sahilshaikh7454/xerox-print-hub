export const orderDay = (time = new Date()) => new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(time)
export const label = (s: string) => s.replaceAll('_',' ').toLowerCase().replace(/^./, letter=>letter.toUpperCase())
export const previewable = (mime: string) => ['application/pdf','image/jpeg','image/png','image/webp'].includes(mime)
