import { primary } from '@/config/site.mjs';
import { ImageResponse } from 'next/og';
export const alt = `${primary.name} — Unofficial Fan Archive`;
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export default function Image() {
  const fontSize = Math.min(190, Math.floor(1000 / (Array.from(primary.name).length + 1)));
  return new ImageResponse(<div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '80px', color: '#f3eef8', background: 'radial-gradient(ellipse at 85% 30%, #51346e, #0c0a11 65%)' }}><div style={{ fontSize: 18, letterSpacing: 6, color: '#d4b7fa', display: 'flex' }}>VOICE / MUSIC / MEMORIES</div><div style={{ fontSize, fontWeight: 800, letterSpacing: -fontSize * 0.07, display: 'flex' }}>{primary.name}<span style={{ color: '#b990f2' }}>.</span></div><div style={{ fontSize: 25, letterSpacing: 4, display: 'flex' }}>UNOFFICIAL FAN ARCHIVE</div></div>, size);
}
