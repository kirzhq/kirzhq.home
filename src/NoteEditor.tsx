import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { Table } from '@tiptap/extension-table'
import { TableRow } from '@tiptap/extension-table-row'
import { TableHeader } from '@tiptap/extension-table-header'
import { TableCell } from '@tiptap/extension-table-cell'
import TaskList from '@tiptap/extension-task-list'
import TaskItem from '@tiptap/extension-task-item'
import TurndownService from 'turndown'
import { marked } from 'marked'

const turndown = new TurndownService({ headingStyle: 'atx', bulletListMarker: '-' })

export default function NoteEditor({ value, onChange, onCancel, onSave }: { value: string; onChange: (value: string) => void; onCancel: () => void; onSave: () => void }) {
  const editor = useEditor({
    extensions: [StarterKit, TaskList, TaskItem.configure({ nested: true }), Table.configure({ resizable: true }), TableRow, TableHeader, TableCell],
    content: marked.parse(value, { async: false }) as string,
    editorProps: { attributes: { class: 'notion-editor', spellcheck: 'true' } },
    onUpdate: ({ editor }) => onChange(turndown.turndown(editor.getHTML())),
  })
  if (!editor) return null
  return <div className="live-note-editor">
    <div className="markdown-toolbar">
      <button className={editor.isActive('heading', { level: 1 }) ? 'active' : ''} onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}>H1</button>
      <button className={editor.isActive('heading', { level: 2 }) ? 'active' : ''} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}>H2</button>
      <button className={editor.isActive('bold') ? 'active' : ''} onClick={() => editor.chain().focus().toggleBold().run()}>B</button>
      <button className={editor.isActive('italic') ? 'active' : ''} onClick={() => editor.chain().focus().toggleItalic().run()}>I</button>
      <button onClick={() => editor.chain().focus().toggleBulletList().run()}>• Список</button>
      <button onClick={() => editor.chain().focus().toggleTaskList().run()}>☑ Задачи</button>
      <button onClick={() => editor.chain().focus().toggleBlockquote().run()}>❝ Цитата</button>
      <button onClick={() => editor.chain().focus().toggleCodeBlock().run()}>{'</>'}</button>
      <button onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}>Таблица</button>
      <button onClick={() => editor.chain().focus().setHorizontalRule().run()}>Линия</button>
    </div>
    <EditorContent editor={editor} />
    <footer><button type="button" onClick={onCancel}>Отмена</button><button type="button" className="save" onClick={onSave}>Сохранить</button></footer>
  </div>
}
