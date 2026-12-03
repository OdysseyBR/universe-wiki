// Mostra o que um crawler SEM JavaScript enxerga da página de categoria.
const html = await (await fetch('http://localhost:4181/category/geografia')).text()
const staticHtml = html.replace(/<script[\s\S]*?<\/script>/g, '')
const links = [...staticHtml.matchAll(/href="\/(category|article)\/[^"]*"/g)].length
const metas = [...staticHtml.matchAll(/<meta /g)].length
const title = (staticHtml.match(/<title>(.*?)<\/title>/) || [])[1]
const text = staticHtml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()

console.log('titulo:      ', title)
console.log('meta tags:   ', metas)
console.log('links intern:', links)
console.log('chars texto: ', text.length)
console.log('--- texto visivel (500 chars) ---')
console.log(text.slice(0, 500))
