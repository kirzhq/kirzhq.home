import ForceGraph2D from 'react-force-graph-2d'
import { useEffect, useRef, useState } from 'react'

type Note = { id: number; text: string }
const title = (text: string) => text.split('\n').map((line) => line.trim()).find(Boolean)?.replace(/^#{1,6}\s+/, '') || 'Без названия'

export default function NoteGraph({ notes, activeId, onOpen, local }: { notes: Note[]; activeId: number | null; onOpen: (id: number) => void; local?: boolean }) {
  const host = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 800, height: 600 })
  useEffect(() => { const observer = new ResizeObserver(([entry]) => setSize({ width: entry.contentRect.width, height: entry.contentRect.height })); if (host.current) observer.observe(host.current); return () => observer.disconnect() }, [])
  const byTitle = new Map(notes.map((note) => [title(note.text).toLocaleLowerCase('ru'), note]))
  const links = notes.flatMap((note) => [...note.text.matchAll(/\[\[([^\]|#]+)(?:[|#][^\]]*)?\]\]/g)].flatMap((match) => {
    const target = byTitle.get(match[1].trim().toLocaleLowerCase('ru'))
    return target ? [{ source: String(note.id), target: String(target.id) }] : []
  }))
  const visibleLinks = local && activeId ? links.filter((link) => link.source === String(activeId) || link.target === String(activeId)) : links
  const linkedIds = new Set(visibleLinks.flatMap((link) => [link.source, link.target])); if (activeId) linkedIds.add(String(activeId))
  const nodes = notes.filter((note) => !local || linkedIds.has(String(note.id))).map((note) => ({ id: String(note.id), name: title(note.text), active: note.id === activeId }))
  return <div className="note-graph" ref={host}><ForceGraph2D width={size.width} height={size.height} graphData={{ nodes, links: visibleLinks }} backgroundColor="rgba(0,0,0,0)" nodeRelSize={5} linkColor={() => 'rgba(130,115,210,.28)'} linkWidth={1.2} nodeCanvasObject={(node, context, scale) => {
    const label = String(node.name); const size = node.active ? 8 : 5
    context.beginPath(); context.arc(node.x!, node.y!, size, 0, Math.PI * 2); context.fillStyle = node.active ? '#8d79ff' : '#7166b8'; context.fill()
    if (scale > 1.25 || node.active) { context.font = `${Math.max(10 / scale, 3)}px sans-serif`; context.fillStyle = '#aaa4bc'; context.textAlign = 'center'; context.fillText(label, node.x!, node.y! + size + 11 / scale) }
  }} onNodeClick={(node) => onOpen(Number(node.id))} /></div>
}
