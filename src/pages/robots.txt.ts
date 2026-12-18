import {property} from '../config/property';
export function GET(){return new Response(property.siteUrl?`User-agent: *\nAllow: /\nSitemap: ${property.siteUrl}/sitemap.xml\n`:'User-agent: *\nDisallow: /\n');}
